import { ImageResponse } from "next/og";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const sizeParam = searchParams.get("size");
  const allowedSizes = [180, 192, 512];
  const size = allowedSizes.includes(Number(sizeParam)) ? Number(sizeParam) : 180;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0a0a0a",
        }}
      >
        <div
          style={{
            width: `${size * 0.68}px`,
            height: `${size * 0.68}px`,
            borderRadius: "50%",
            background: "#10b981",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              color: "#0a0a0a",
              fontSize: `${size * 0.4}px`,
              fontWeight: 700,
            }}
          >
            ✓
          </div>
        </div>
      </div>
    ),
    {
      width: size,
      height: size,
    }
  );
}
