"use client";

import { useMyList, useProgress } from "../lib/storage";
import { readHref } from "../lib/types";
import BookRow from "./bookRow";

const FINISHED = 0.98;

/** "Continue reading" and "My List". Each shows only when it has books. */
export default function PersonalRows() {
  const myList = useMyList();
  const unfinished = useProgress()?.filter((item) => item.fraction < FINISHED);

  return (
    <>
      {!!unfinished?.length && (
        <BookRow
          title="Continue reading"
          books={unfinished.map((item) => item.book)}
          bookHref={(book) => readHref(book.id)}
          progress={Object.fromEntries(unfinished.map((item) => [item.book.id, item.fraction]))}
        />
      )}
      {!!myList?.length && <BookRow title="My List" books={myList} href="/saved" />}
    </>
  );
}
