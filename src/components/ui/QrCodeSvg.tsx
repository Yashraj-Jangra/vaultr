"use client";

import React, { useMemo } from "react";
import { generateQrMatrix } from "@/lib/qr";

export function QrCodeSvg({ value, size = 176 }: { value: string; size?: number }) {
  const { dim, pathData } = useMemo(() => {
    const { size: matrixSize, modules } = generateQrMatrix(value);
    const cmds: string[] = [];
    for (let r = 0; r < matrixSize; r++) {
      for (let c = 0; c < matrixSize; c++) {
        if (modules[r * matrixSize + c]) {
          cmds.push(`M${c},${r}h1v1h-1z`);
        }
      }
    }
    return { dim: matrixSize, pathData: cmds.join("") };
  }, [value]);

  const quiet = 2;
  const total = dim + quiet * 2;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`${-quiet} ${-quiet} ${total} ${total}`}
      role="img"
      aria-label="TOTP Authenticator QR Code"
      className="rounded-lg bg-white p-1"
      shapeRendering="crispEdges"
    >
      <rect x={-quiet} y={-quiet} width={total} height={total} fill="#ffffff" />
      <path d={pathData} fill="#09090b" />
    </svg>
  );
}
