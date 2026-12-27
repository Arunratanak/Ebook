/**
 * The home page slideshow. Each id is a Project Gutenberg number, and needs a
 * cover in public/covers/<id>.webp, about 680px wide. The gradient shows until
 * the cover has loaded.
 */
export const featured = [
  {
    eyebrow: "Featured classic",
    id: "1342",
    title: "Pride & Prejudice",
    author: "Jane Austen",
    year: "1813",
    genre: "Novel",
    description:
      "Elizabeth Bennet has a quick tongue, four sisters, and no fortune. When the proud Mr. Darcy arrives in the neighborhood, first impressions turn out to be the least reliable thing in Hertfordshire.",
    coverGradient: "linear-gradient(180deg, #d5b07d 0%, #b89665 18%, #735d41 38%, #33251d 70%, #1d1416 100%)",
  },
  {
    eyebrow: "Featured romance",
    id: "161",
    title: "Sense & Sensibility",
    author: "Jane Austen",
    year: "1811",
    genre: "Classic",
    description:
      "A story of sisters, heartbreak, and second chances, where feeling and judgment collide in a world shaped by class and expectation.",
    coverGradient: "linear-gradient(180deg, #c4a37d 0%, #9d7a5c 18%, #5d4334 42%, #2a1b1b 70%, #171317 100%)",
  },
  {
    eyebrow: "Featured literary",
    id: "158",
    title: "Emma",
    author: "Jane Austen",
    year: "1815",
    genre: "Novel",
    description:
      "A clever young woman with a talent for meddling discovers that her best intentions are not always the right ones.",
    coverGradient: "linear-gradient(180deg, #b7c1a0 0%, #8d9d7b 20%, #4b5a46 42%, #1f261f 70%, #171a17 100%)",
  },
  {
    eyebrow: "Featured classic",
    id: "105",
    title: "Persuasion",
    author: "Jane Austen",
    year: "1817",
    genre: "Romance",
    description:
      "An old heartbreak returns with new maturity, and a second chance is offered to those brave enough to pursue it.",
    coverGradient: "linear-gradient(180deg, #d8bf96 0%, #ad8769 18%, #5e4739 44%, #201915 72%, #181214 100%)",
  },
  {
    eyebrow: "Featured gothic",
    id: "84",
    title: "Frankenstein",
    author: "Mary Shelley",
    year: "1818",
    genre: "Horror",
    description:
      "A young scientist brings a creature to life and runs from what he has made. Alone and rejected, the creature sets out to find him.",
    coverGradient: "linear-gradient(180deg, #f2f3ec 0%, #b9c49c 28%, #8fa164 50%, #718a40 72%, #37451f 100%)",
  },
];
