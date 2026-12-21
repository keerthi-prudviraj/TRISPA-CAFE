export function TrispaLogo({
  size = 28,
  light = false,
}: {
  size?: number;
  light?: boolean;
}) {
  return (
    <img
      src={light ? "/images/icon-light.svg" : "/images/icon.svg"}
      alt="TRISPA CAFÉ"
      style={{
        width: (size + 8) * 1.38,
        height: size + 8,
        objectFit: "contain",
      }}
      className="shrink-0"
    />
  );
}
