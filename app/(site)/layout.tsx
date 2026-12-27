import InstallPrompt from "../components/installPrompt";
import SiteHeader from "../components/siteHeader";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      {children}
      <footer className="site-footer">
        Free ebooks from <a href="https://www.gutenberg.org">Project Gutenberg</a>. Synopses and
        modern titles from <a href="https://openlibrary.org">Open Library</a>.
      </footer>
      <InstallPrompt />
    </>
  );
}
