import "./globals.css";
import Nav from "../components/Nav";

export const metadata = {
  title: "Dating App",
  description: "A verified dating app built with Next.js and Supabase",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="antialiased">
        <Nav />
        {children}
      </body>
    </html>
  );
}