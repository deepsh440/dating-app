import "./globals.css";
import Nav from "../components/Nav";
import BottomNav from "../components/BottomNav";
import RomanticBackdrop from "../components/RomanticBackdrop";
import ContactRequestPopup from "../components/ContactRequestPopup";

// Runs before the page draws, so a dark-mode user never sees a flash of light.
const THEME_SCRIPT = `try{if(localStorage.getItem('theme')==='dark'){document.documentElement.setAttribute('data-theme','dark');}}catch(e){}`;

export const metadata = {
  title: "Dating App",
  description: "A verified dating app built with Next.js and Supabase",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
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