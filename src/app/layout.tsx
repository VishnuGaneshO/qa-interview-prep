import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { TopNav } from "@/components/TopNav";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Quality Workbench | Testing Interview Practice & Skill Building",
  description:
    "Interactive mock interviews, Question Bank, Job Analysis, and hands-on Sandboxes (Java Programming coding challenges and output tracing, SQL Runner, Spot the Bug, and Manual Testing Drills) across Core Java, Selenium, Playwright, Postman, REST Assured, JMeter, SQL, and Manual Testing.",
  keywords: [
    "Quality Workbench",
    "Java programming",
    "OpenJDK 25",
    "output tracing",
    "Selenium",
    "Playwright",
    "Postman",
    "REST Assured",
    "JMeter",
    "SQL",
    "Manual Testing",
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-page text-primary font-sans overflow-x-clip selection:bg-[#0F766E]/15 selection:text-[#18181B]">
        <TopNav />
        <div className="w-full min-h-[calc(100vh-4rem)] bg-page">
          {children}
        </div>
      </body>
    </html>
  );
}
