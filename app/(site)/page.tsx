import BookRow from "../components/bookRow";
import HeroSection from "../components/heroSection";
import PersonalRows from "../components/personalRows";
import { toBook } from "../lib/catalog";
import { featured } from "../lib/featured";
import { genres, type Genre } from "../lib/genres";
import { getServerCatalog } from "../lib/serverCatalog";

const ROW_LENGTH = 20;

const homeGenres: Genre[] = [
  "classics",
  "romance",
  "mystery",
  "science-fiction-fantasy",
  "horror",
  "adventure",
  "children",
  "philosophy",
  "history",
  "biography",
  "poetry",
];

export default function HomePage() {
  const catalog = getServerCatalog();
  const slides = featured.flatMap((slide) => {
    const book = catalog.find(slide.id);
    return book ? [{ ...slide, book: toBook(book) }] : [];
  });

  return (
    <main>
      <HeroSection slides={slides} />
      <div className="book-shelves">
        <PersonalRows />
        <BookRow title="Top 10 on Project Gutenberg" books={catalog.top(10)} ranked />
        {homeGenres.map((genre) => (
          <BookRow
            key={genre}
            title={genres[genre]}
            books={catalog.browse({ genre }, 0, ROW_LENGTH).books}
            href={`/library?genre=${genre}`}
          />
        ))}
      </div>
    </main>
  );
}
