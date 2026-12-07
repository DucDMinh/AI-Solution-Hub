// Placeholder route cho Layer 0 (walking skeleton). UI thật bổ sung từ Layer 0.05+.
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
