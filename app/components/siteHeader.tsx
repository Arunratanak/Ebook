"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import OpenFileButton from "./openFileButton";

const navLinks = [
  { href: "/", label: "Home" },
  { href: "/fiction", label: "Fiction" },
  { href: "/non-fiction", label: "Non-Fiction" },
  { href: "/library", label: "Library" },
  { href: "/saved", label: "My List" },
];

function NavLinks({ pathname, onNavigate }: { pathname?: string; onNavigate?: () => void }) {
  return navLinks.map(({ href, label }) => (
    <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} onClick={onNavigate}>
      {label}
    </Link>
  ));
}

// The path of a dynamic route is not known while prerendering, so this part
// needs a Suspense boundary.
function CurrentNavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return <NavLinks pathname={usePathname()} onNavigate={onNavigate} />;
}

export default function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="site-header">
      <div className="site-header__inner">
        <Link href="/" className="brand" onClick={closeMenu}>
          Folio
        </Link>

        <nav aria-label="Main navigation" className="hero__nav">
          <Suspense fallback={<NavLinks />}>
            <CurrentNavLinks />
          </Suspense>
        </nav>

        <div className="hero__actions">
          <Link href="/search" className="search-link" aria-label="Search" onClick={closeMenu}>
            <svg aria-hidden="true" className="search-link__icon" viewBox="0 0 20 20" fill="currentColor">
              <path
                fillRule="evenodd"
                d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.39 4.389a1 1 0 01-1.414 1.414l-4.389-4.39A6 6 0 012 8z"
                clipRule="evenodd"
              />
            </svg>
            <span className="search-link__text">Search</span>
          </Link>
          <OpenFileButton iconOnly />
          <Link href="/profile" className="profile-button" aria-label="Your reading" onClick={closeMenu}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="currentColor">
              <path d="M10 10a4 4 0 100-8 4 4 0 000 8zm-7 8a7 7 0 0114 0z" />
            </svg>
          </Link>
          <button
            type="button"
            className="menu-button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? "✕" : "☰"}
          </button>
        </div>
      </div>

      <nav id="mobile-navigation" aria-label="Mobile navigation" hidden={!menuOpen} className="mobile-nav">
        <Suspense fallback={<NavLinks />}>
          <CurrentNavLinks onNavigate={closeMenu} />
        </Suspense>
      </nav>
    </header>
  );
}
