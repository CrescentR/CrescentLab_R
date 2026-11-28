import type { Metadata } from "next";
import { ReactNode } from "react";
import { Providers } from "./providers";
import { Instrument_Serif, JetBrains_Mono, Noto_Serif_SC } from "next/font/google";
import "./globals.css";

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-instrument-serif", display: "swap",
});
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"], weight: ["400", "600"], variable: "--font-jetbrains-mono", display: "swap",
});
// 中文字体文件按 unicode-range 分片，不做预加载
const notoSerifSC = Noto_Serif_SC({
  weight: ["600", "700"], preload: false, variable: "--font-noto-serif-sc", display: "swap",
});

export const metadata: Metadata = {
  title: "CrescentLab 后台控制台",
  description: "CrescentLab 内容管理后台。",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html className={`${instrumentSerif.variable} ${jetbrainsMono.variable} ${notoSerifSC.variable}`} lang="zh-CN">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
