import type { Metadata } from "next";
import {
  Charm,
  Mali,
  Noto_Sans_Lao,
  Noto_Serif_Lao,
  Phetsarath,
  Srisakdi,
} from "next/font/google";
import "./globals.css";

const notoSansLao = Noto_Sans_Lao({
  subsets: ["lao"],
  weight: ["400", "700"],
  variable: "--font-noto-sans-lao",
});

const notoSerifLao = Noto_Serif_Lao({
  subsets: ["lao"],
  weight: ["400", "700"],
  variable: "--font-noto-serif-lao",
  preload: false,
});

const phetsarath = Phetsarath({
  subsets: ["lao"],
  weight: ["400", "700"],
  variable: "--font-phetsarath",
  preload: false,
  adjustFontFallback: false,
});

const mali = Mali({
  subsets: ["latin", "thai"],
  weight: ["400", "700"],
  variable: "--font-mali",
  preload: false,
});

const srisakdi = Srisakdi({
  subsets: ["latin", "thai"],
  weight: ["400", "700"],
  variable: "--font-srisakdi",
  preload: false,
});

const charm = Charm({
  subsets: ["latin", "thai"],
  weight: ["400", "700"],
  variable: "--font-charm",
  preload: false,
});

export const metadata: Metadata = {
  title: "Laosub Ai - AI ຖອດສຽງພາສາລາວ",
  description: "ສ້າງຊັບໄຕເຕິລພາສາລາວອັດຕະໂນມັດສຳລັບວິດີໂອສັ້ນ",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="lo">
      <body
        className={`${notoSansLao.variable} ${notoSerifLao.variable} ${phetsarath.variable} ${mali.variable} ${srisakdi.variable} ${charm.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}