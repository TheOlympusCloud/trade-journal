// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as vela from "@luxalgo/vela";
import { PATTERN_FIXES } from "../src/lib/pattern-fixes";

// The chart fixes (`components/vela-*.ts`) override, wrap or call Vela internals, and skip a
// fix whose target is missing so the chart still opens. A Vela upgrade that renames one would
// drop that fix without a word; this test fails instead. It checks the installed Vela with no
// fix applied, so keep it in step with the fixes.

type Obj = Record<PropertyKey, unknown>;

/** The names in `names` that are not functions on `target`. */
const missing = (target: unknown, names: readonly string[]) =>
  names.filter((name) => typeof (target as Obj | null | undefined)?.[name] !== "function");

/** The fields in `names` that `target` does not have (the fixes read them as plain values). */
const absent = (target: unknown, names: readonly string[]) =>
  names.filter((name) => !(target && typeof target === "object" && name in target));

/** The fixes patch the prototype, so a method moved onto the instance would escape them. */
const proto = (target: unknown) => (target ? (Object.getPrototypeOf(target) as Obj) : null);

describe("Vela drawing types the fixes replace", () => {
  const overridden: Record<string, readonly string[]> = {
    // vela-pattern-fixes.ts
    ...Object.fromEntries(
      PATTERN_FIXES.map((fix) => [fix.type, ["vertexLabels", "readProps", "writeProps"]]),
    ),
    // vela-calculation-fixes.ts
    datepricerange: ["priceLabel", "timeLabel"],
    fixedrangevp: ["barsInSpan", "compute"],
    anchoredvwap: ["series"],
    fibretracement: ["levelLines", "entryLines", "priceRange", "readProps", "writeProps", "schema"],
    fibextension: ["levelLines", "entryLines"],
    fibextensiontrend: ["entryLines"],
    position: ["prices", "rewardPct", "riskPct", "targetLabel", "stopLabel"],
  };

  it("keeps the registry hooks", () => {
    expect(missing(vela, ["getDrawingType", "registerDrawingType"])).toEqual([]);
  });

  it.each(Object.entries(overridden))("%s keeps the methods the fix overrides", (type, names) => {
    const meta = vela.getDrawingType(type as vela.DrawingTypeKey);
    expect(meta, `drawing type ${type}`).toBeDefined();
    expect(missing(meta!.create({ paneId: "price" }), names)).toEqual([]);
  });
});

describe("Vela chart internals the fixes wrap", () => {
  let chart: vela.Vela;
  let native: Obj;

  beforeAll(() => {
    // jsdom has no canvas, CSS.escape, ResizeObserver or Web Animations; Vela only needs
    // stand-ins to mount its canvas renderer. No WebGL context means the canvas fallback.
    const ctx2d = new Proxy({} as Obj, {
      get: (t, p) => (p in t ? t[p] : p === "measureText" ? () => ({ width: 0 }) : () => undefined),
      set: (t, p, v) => ((t[p] = v), true),
    });
    HTMLCanvasElement.prototype.getContext = function (kind: string) {
      return kind === "2d" ? ctx2d : null;
    } as typeof HTMLCanvasElement.prototype.getContext;
    Object.assign(globalThis, {
      CSS: { escape: (s: string) => s },
      ResizeObserver: class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    });
    Element.prototype.animate = () => ({ cancel() {} }) as unknown as Animation;
    const host = document.body.appendChild(document.createElement("div"));
    chart = new vela.Vela(host, { symbol: "TEST:TEST", timeframe: "1h", drawings: true });
    // `chart.renderer` is a control wrapping the active renderer, as the fixes expect.
    const control = chart.renderer as unknown as Obj;
    native = (control.coords ? control : control.renderer) as Obj;
  });
  afterAll(() => chart?.destroy());

  it("vela-depth-fix: the drawing controller's startZ", () => {
    const ctrl = (chart.drawings as unknown as Obj).ctrl;
    expect(missing(proto(ctrl), ["startZ"])).toEqual([]);
    expect(absent((ctrl as Obj | undefined)?.store, ["zCounter"])).toEqual([]);
  });

  it("vela-dash-fix: the drawing painter and the indicator drawing scene", () => {
    const userDrawings = native.userDrawings as Obj | undefined;
    const slices = native.indicatorSlices as Obj | undefined;
    expect(missing(proto(userDrawings?.painter), ["paintAll", "paintGhost"])).toEqual([]);
    expect(missing(proto(slices?.drawScene), ["render"])).toEqual([]);
  });

  it("vela-view-limits: zoom clamps and the price fit", () => {
    const names = ["clampViewport", "priceScaleBy", "setManualScale"];
    expect(missing(proto(native), names)).toEqual([]);
    expect(missing(native.coords, ["visibleLogicalRange"])).toEqual([]);
    expect(absent(native.coords, ["width", "spacingScale"])).toEqual([]);
    expect(absent(native, ["bars", "scaleDragHolder"])).toEqual([]);
    expect(missing(proto(native.chrome), ["paneDrawingsRange"])).toEqual([]);
  });

  it("vela-calculation-fixes: the visible range profile layer", () => {
    const layer = native.vpvrRenderer as Obj | undefined;
    expect(missing(layer, ["render"])).toEqual([]);
    expect(absent(layer, ["ctx", "canvas"])).toEqual([]);
    expect(missing(native.coords, ["priceToY"])).toEqual([]);
    const gateway = (native.userDrawings as Obj | undefined)?.seriesGateway;
    expect(missing(gateway, ["seriesInRange"])).toEqual([]);
  });

  it("vela-calculation-fixes: the projector Vela hands the drawings", () => {
    expect(missing(proto(native), ["drawingProjector"])).toEqual([]);
    const projector = (native.drawingProjector as () => unknown).call(native);
    const names = ["xOf", "yOf", "barsBetween", "barsInRange", "seriesInRange"];
    expect(missing(projector, names)).toEqual([]);
  });

  it("vela-calculation-fixes: the native VWAP", () => {
    // Vela registers its native indicators when a chart is created.
    expect(missing(vela, ["getNativeIndicator", "registerNativeIndicator"])).toEqual([]);
    const descriptor = vela.getNativeIndicator("vwap") as unknown as Obj | undefined;
    expect(missing(descriptor, ["create", "defaultInputs", "inputsSchema"])).toEqual([]);
    const spec = ((descriptor!.create as () => Obj)().spec ?? null) as Obj | null;
    expect(missing(spec, ["compute"])).toEqual([]);
    expect(Array.isArray(spec?.inputs)).toBe(true);
  });
});
