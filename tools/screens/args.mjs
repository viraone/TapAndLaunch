export const DEFAULT_BASE = "http://rickshaw-practice.localhost:3100";
export const DEFAULT_PATHS = ["/", "/calendar", "/contact", "/friday-night-comedy"];
export const DEFAULT_WIDTHS = [375, 1200];
export const DEFAULT_HEIGHT = 900;

export function parseArgs(argv) {
  let base = DEFAULT_BASE;
  let paths = DEFAULT_PATHS;
  let widths = DEFAULT_WIDTHS;
  let sizes = null;

  for (const arg of argv) {
    if (arg.startsWith("http://") || arg.startsWith("https://")) {
      base = arg.endsWith("/") ? arg.slice(0, -1) : arg;
    } else if (arg.startsWith("/")) {
      if (paths === DEFAULT_PATHS) {
        paths = [arg];
      } else {
        paths.push(arg);
      }
    } else if (arg.startsWith("--widths=")) {
      const parsed = arg
        .slice("--widths=".length)
        .split(",")
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0);
      if (parsed.length > 0) {
        widths = parsed;
      }
    } else if (arg.startsWith("--sizes=")) {
      const parsed = arg
        .slice("--sizes=".length)
        .split(",")
        .map((pair) => pair.split("x").map(Number))
        .filter((pair) => pair.length === 2 && pair.every((n) => Number.isInteger(n) && n > 0))
        .map(([width, height]) => ({ width, height }));
      if (parsed.length > 0) {
        sizes = parsed;
      }
    } else {
      throw new Error("Unknown argument: " + arg);
    }
  }

  return { base, paths, widths, sizes: sizes ?? widths.map((width) => ({ width, height: DEFAULT_HEIGHT })) };
}

export function fileNameFor(path, width, height) {
  const name = path === "/" ? "home" : path.replace(/^\//, "").replace(/\//g, "-");
  const size = height && height !== DEFAULT_HEIGHT ? `${width}x${height}` : `${width}`;
  return `${name}-${size}.png`;
}
