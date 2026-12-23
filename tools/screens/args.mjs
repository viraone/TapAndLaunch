export const DEFAULT_BASE = "http://rickshaw-practice.localhost:3100";
export const DEFAULT_PATHS = ["/", "/calendar", "/contact", "/friday-night-comedy"];
export const DEFAULT_WIDTHS = [375, 1200];

export function parseArgs(argv) {
  let base = DEFAULT_BASE;
  let paths = DEFAULT_PATHS;
  let widths = DEFAULT_WIDTHS;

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
    } else {
      throw new Error("Unknown argument: " + arg);
    }
  }

  return { base, paths, widths };
}

export function fileNameFor(path, width) {
  const name = path === "/" ? "home" : path.replace(/^\//, "").replace(/\//g, "-");
  return `${name}-${width}.png`;
}
