import type { RootGenreId } from '@domain/books/utils/genre-taxonomy.data';
import { normalizeSeriesKey } from '@domain/series/utils/series.utils';

export interface CuratedSagaSeed {
  readonly query: string;
  readonly authorHint: string;
  readonly rootGenreId: RootGenreId;
}

type CuratedSeedTuple = readonly [query: string, authorHint: string];

export const CURATED_SAGAS_BY_GENRE_ES: Readonly<Record<RootGenreId, readonly CuratedSeedTuple[]>> =
  {
    fantasy: [
      ['El Archivo de las Tormentas', 'Brandon Sanderson'],
      ['Nacidos de la Bruma', 'Brandon Sanderson'],
      ['El Señor de los Anillos', 'J. R. R. Tolkien'],
      ['Crónica del Asesino de Reyes', 'Patrick Rothfuss'],
      ['Canción de hielo y fuego', 'George R. R. Martin'],
    ],
    'science-fiction': [
      ['Dune', 'Frank Herbert'],
      ['Fundación', 'Isaac Asimov'],
      ['El problema de los tres cuerpos', 'Cixin Liu'],
      ['Amanecer Rojo', 'Pierce Brown'],
      ['The Expanse', 'James S. A. Corey'],
    ],
    mystery: [
      ['Trilogía del Baztán', 'Dolores Redondo'],
      ['Hércules Poirot', 'Agatha Christie'],
      ['Inspectora Elena Blanco', 'Carmen Mola'],
      ['Sherlock Holmes', 'Arthur Conan Doyle'],
      ['Serie Bevilacqua y Chamorro', 'Lorenzo Silva'],
    ],
    thriller: [
      ['Reina Roja', 'Juan Gómez-Jurado'],
      ['La asistenta', 'Freida McFadden'],
      ['Millennium', 'Stieg Larsson'],
      ['El silencio de la ciudad blanca', 'Eva García Sáenz de Urturi'],
      ['Jack Reacher', 'Lee Child'],
    ],
    horror: [
      ['La Torre Oscura', 'Stephen King'],
      ['Crónicas vampíricas', 'Anne Rice'],
      ['Los libros de sangre', 'Clive Barker'],
      ['El resplandor', 'Stephen King'],
      ['Mitos de Cthulhu', 'H. P. Lovecraft'],
    ],
    romance: [
      ['Los Bridgerton', 'Julia Quinn'],
      ['Forastera', 'Diana Gabaldon'],
      ['A través de mi ventana', 'Ariana Godoy'],
      ['Saga Valeria', 'Elísabet Benavent'],
      ['Una corte de rosas y espinas', 'Sarah J. Maas'],
    ],
    history: [
      ['La historia de España', 'Arturo Pérez-Reverte'],
      ['SPQR', 'Mary Beard'],
      ['Trilogía de África', 'Santiago Posteguillo'],
      ['El siglo XX', 'Ken Follett'],
      ['Imperios del mar', 'Roger Crowley'],
    ],
    'historical-fiction': [
      ['Los pilares de la Tierra', 'Ken Follett'],
      ['Trilogía de Escipión', 'Santiago Posteguillo'],
      ['Las aventuras del capitán Alatriste', 'Arturo Pérez-Reverte'],
      ['La catedral del mar', 'Ildefonso Falcones'],
      ['Trilogía del siglo', 'Ken Follett'],
    ],
    classics: [
      ['En busca del tiempo perdido', 'Marcel Proust'],
      ['Los tres mosqueteros', 'Alexandre Dumas'],
      ['La Divina Comedia', 'Dante Alighieri'],
      ['La Ilíada y la Odisea', 'Homero'],
      ['La comedia humana', 'Honoré de Balzac'],
    ],
    'contemporary-fiction': [
      ['Dos amigas', 'Elena Ferrante'],
      ['El cementerio de los libros olvidados', 'Carlos Ruiz Zafón'],
      ['Trilogía de Nueva York', 'Paul Auster'],
      ['La familia Malaussène', 'Daniel Pennac'],
      ['Los episodios nacionales', 'Benito Pérez Galdós'],
    ],
    adventure: [
      ['Las aventuras de Tintín', 'Hergé'],
      ['Percy Jackson', 'Rick Riordan'],
      ['La isla del tesoro', 'Robert Louis Stevenson'],
      ['Los cuatro de Baker Street', 'J. B. Djian'],
      ['Dirk Pitt', 'Clive Cussler'],
    ],
    'young-adult': [
      ['Harry Potter', 'J. K. Rowling'],
      ['Los juegos del hambre', 'Suzanne Collins'],
      ['Percy Jackson y los dioses del Olimpo', 'Rick Riordan'],
      ['Divergente', 'Veronica Roth'],
      ['El corredor del laberinto', 'James Dashner'],
    ],
    biography: [
      ['Diarios de Anaïs Nin', 'Anaïs Nin'],
      ['Autobiografía de Churchill', 'Winston Churchill'],
      ['Memorias de Adriano', 'Marguerite Yourcenar'],
      ['La marcha de Radetzky', 'Joseph Roth'],
    ],
    nonfiction: [
      ['Sapiens', 'Yuval Noah Harari'],
      ['Guns, Germs, and Steel', 'Jared Diamond'],
      ['Thinking, Fast and Slow', 'Daniel Kahneman'],
      ['Historia del tiempo', 'Stephen Hawking'],
    ],
    'science-tech': [
      ['Cosmos', 'Carl Sagan'],
      ['Breve historia del tiempo', 'Stephen Hawking'],
      ['The Pragmatic Programmer', 'Andrew Hunt'],
      ['El gen egoísta', 'Richard Dawkins'],
    ],
    'philosophy-psychology': [
      ['Así habló Zaratustra', 'Friedrich Nietzsche'],
      ['El mundo de Sofía', 'Jostein Gaarder'],
      ['Meditaciones', 'Marco Aurelio'],
      ['El hombre en busca de sentido', 'Viktor Frankl'],
    ],
    poetry: [
      ['Hojas de hierba', 'Walt Whitman'],
      ['Veinte poemas de amor', 'Pablo Neruda'],
      ['Las flores del mal', 'Charles Baudelaire'],
      ['Romancero gitano', 'Federico García Lorca'],
    ],
    'comics-manga': [
      ['One Piece', 'Eiichiro Oda'],
      ['The Sandman', 'Neil Gaiman'],
      ['Watchmen', 'Alan Moore'],
      ['Fullmetal Alchemist', 'Hiromu Arakawa'],
      ['Berserk', 'Kentaro Miura'],
    ],
    'self-help': [
      ['Hábitos atómicos', 'James Clear'],
      ['Los 7 hábitos de la gente altamente efectiva', 'Stephen R. Covey'],
      ['Cómo ganar amigos e influir sobre las personas', 'Dale Carnegie'],
      ['El poder del ahora', 'Eckhart Tolle'],
    ],
  };

export const CURATED_SAGAS_BY_GENRE_EN: Readonly<Record<RootGenreId, readonly CuratedSeedTuple[]>> =
  {
    fantasy: [
      ['The Stormlight Archive', 'Brandon Sanderson'],
      ['Mistborn', 'Brandon Sanderson'],
      ['The Lord of the Rings', 'J. R. R. Tolkien'],
      ['The Kingkiller Chronicle', 'Patrick Rothfuss'],
      ['A Song of Ice and Fire', 'George R. R. Martin'],
    ],
    'science-fiction': [
      ['Dune', 'Frank Herbert'],
      ['Foundation', 'Isaac Asimov'],
      ['The Three-Body Problem', 'Cixin Liu'],
      ['Red Rising', 'Pierce Brown'],
      ['The Expanse', 'James S. A. Corey'],
    ],
    mystery: [
      ['Hercule Poirot', 'Agatha Christie'],
      ['Sherlock Holmes', 'Arthur Conan Doyle'],
      ['Chief Inspector Armand Gamache', 'Louise Penny'],
      ['The Baztán Trilogy', 'Dolores Redondo'],
      ['Dublin Murder Squad', 'Tana French'],
    ],
    thriller: [
      ['Millennium', 'Stieg Larsson'],
      ['The Housemaid', 'Freida McFadden'],
      ['Red Queen', 'Juan Gómez-Jurado'],
      ['Jack Reacher', 'Lee Child'],
      ['Robert Langdon', 'Dan Brown'],
    ],
    horror: [
      ['The Dark Tower', 'Stephen King'],
      ['The Vampire Chronicles', 'Anne Rice'],
      ['Books of Blood', 'Clive Barker'],
      ['The Shining', 'Stephen King'],
      ['Cthulhu Mythos', 'H. P. Lovecraft'],
    ],
    romance: [
      ['Bridgerton', 'Julia Quinn'],
      ['Outlander', 'Diana Gabaldon'],
      ['A Court of Thorns and Roses', 'Sarah J. Maas'],
      ['The Selection', 'Kiera Cass'],
      ['Twilight', 'Stephenie Meyer'],
    ],
    history: [
      ['The Century Trilogy', 'Ken Follett'],
      ['SPQR', 'Mary Beard'],
      ['The Civil War', 'Shelby Foote'],
      ['Empires of the Sea', 'Roger Crowley'],
    ],
    'historical-fiction': [
      ['Kingsbridge', 'Ken Follett'],
      ['The Century Trilogy', 'Ken Follett'],
      ['Captain Alatriste', 'Arturo Pérez-Reverte'],
      ['Wolf Hall', 'Hilary Mantel'],
      ['Master and Commander', 'Patrick O’Brian'],
    ],
    classics: [
      ['In Search of Lost Time', 'Marcel Proust'],
      ['The Three Musketeers', 'Alexandre Dumas'],
      ['The Divine Comedy', 'Dante Alighieri'],
      ['The Human Comedy', 'Honoré de Balzac'],
    ],
    'contemporary-fiction': [
      ['Neapolitan Novels', 'Elena Ferrante'],
      ['The Cemetery of Forgotten Books', 'Carlos Ruiz Zafón'],
      ['The New York Trilogy', 'Paul Auster'],
      ['The Rabbit Series', 'John Updike'],
    ],
    adventure: [
      ['Percy Jackson & the Olympians', 'Rick Riordan'],
      ['The Adventures of Tintin', 'Hergé'],
      ['Dirk Pitt', 'Clive Cussler'],
      ['Jack Ryan', 'Tom Clancy'],
    ],
    'young-adult': [
      ['Harry Potter', 'J. K. Rowling'],
      ['The Hunger Games', 'Suzanne Collins'],
      ['Percy Jackson & the Olympians', 'Rick Riordan'],
      ['Divergent', 'Veronica Roth'],
      ['The Maze Runner', 'James Dashner'],
    ],
    biography: [
      ['The Diary of Anaïs Nin', 'Anaïs Nin'],
      ['Memoirs of Hadrian', 'Marguerite Yourcenar'],
      ['The Years of Lyndon Johnson', 'Robert A. Caro'],
    ],
    nonfiction: [
      ['Sapiens', 'Yuval Noah Harari'],
      ['Guns, Germs, and Steel', 'Jared Diamond'],
      ['Thinking, Fast and Slow', 'Daniel Kahneman'],
    ],
    'science-tech': [
      ['Cosmos', 'Carl Sagan'],
      ['A Brief History of Time', 'Stephen Hawking'],
      ['The Selfish Gene', 'Richard Dawkins'],
    ],
    'philosophy-psychology': [
      ['Thus Spoke Zarathustra', 'Friedrich Nietzsche'],
      ["Sophie's World", 'Jostein Gaarder'],
      ['Meditations', 'Marcus Aurelius'],
    ],
    poetry: [
      ['Leaves of Grass', 'Walt Whitman'],
      ['Twenty Love Poems', 'Pablo Neruda'],
      ['The Flowers of Evil', 'Charles Baudelaire'],
    ],
    'comics-manga': [
      ['One Piece', 'Eiichiro Oda'],
      ['The Sandman', 'Neil Gaiman'],
      ['Fullmetal Alchemist', 'Hiromu Arakawa'],
      ['Berserk', 'Kentaro Miura'],
    ],
    'self-help': [
      ['Atomic Habits', 'James Clear'],
      ['The 7 Habits of Highly Effective People', 'Stephen R. Covey'],
      ['How to Win Friends and Influence People', 'Dale Carnegie'],
    ],
  };

const COLD_START_GENRE_ORDER: readonly RootGenreId[] = [
  'fantasy',
  'science-fiction',
  'young-adult',
  'thriller',
  'mystery',
  'historical-fiction',
];

/**
 * Selects curated saga seeds by round-robining across the requested root genres.
 * Falls back to broad classic genres when `rootGenreIds` is empty (cold start).
 */
export function selectCuratedSagasForGenres(
  rootGenreIds: readonly RootGenreId[],
  lang: 'es' | 'en',
  maxCount: number,
  excludedKeys: ReadonlySet<string> = new Set()
): CuratedSagaSeed[] {
  if (maxCount <= 0) return [];

  const dictionary = lang === 'en' ? CURATED_SAGAS_BY_GENRE_EN : CURATED_SAGAS_BY_GENRE_ES;
  const uniqueGenres: RootGenreId[] = [];
  const seenGenres = new Set<RootGenreId>();
  for (const id of rootGenreIds) {
    if (!seenGenres.has(id)) {
      seenGenres.add(id);
      uniqueGenres.push(id);
    }
  }
  const activeGenres = uniqueGenres.length > 0 ? uniqueGenres : COLD_START_GENRE_ORDER;

  const selected: CuratedSagaSeed[] = [];
  const seenQueries = new Set<string>();
  const cursors = new Map<RootGenreId, number>();

  let progressed = true;
  while (selected.length < maxCount && progressed) {
    progressed = false;
    for (const rootGenreId of activeGenres) {
      if (selected.length >= maxCount) break;
      const list = dictionary[rootGenreId];
      if (!list || list.length === 0) continue;

      let cursor = cursors.get(rootGenreId) ?? 0;
      while (cursor < list.length) {
        const [query, authorHint] = list[cursor++];
        const normalizedKey = normalizeSeriesKey(query);
        if (!normalizedKey || seenQueries.has(normalizedKey) || excludedKeys.has(normalizedKey)) {
          continue;
        }
        seenQueries.add(normalizedKey);
        selected.push({ query, authorHint, rootGenreId });
        progressed = true;
        break;
      }
      cursors.set(rootGenreId, cursor);
    }
  }

  return selected;
}
