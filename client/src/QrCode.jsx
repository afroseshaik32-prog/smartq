import { useEffect, useState } from "react";
import QRCode from "qrcode";

export default function QrCode({ value, label = "QR code", size = 150 }) {
  const [source, setSource] = useState("");
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, { width: size, margin: 2, errorCorrectionLevel: "M" }).then((url) => { if (active) setSource(url); });
    return () => { active = false; };
  }, [value, size]);
  return source ? <img src={source} alt={label} width={size} height={size} /> : <span>Preparing QR…</span>;
}
