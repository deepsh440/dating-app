import "./globals.css";
import Nav from "../components/Nav";
import BottomNav from "../components/BottomNav";
import RomanticBackdrop from "../components/RomanticBackdrop";
import ContactRequestPopup from "../components/ContactRequestPopup";

export const metadata = {
  title: "Dating App",
  description: "A verified dating app built with Next.js and Supabase",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="antialiased pb-20">
        <Nav />
        <RomanticBackdrop />
        {children}
        <BottomNav />
        <ContactRequestPopup />
      </body>
    </html>
  );
}