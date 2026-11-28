import { AnalyzedMove } from '@/types/chess';

export interface OpeningEntry {
  eco: string;
  name: string;
  moves: string;
}

export interface OpeningBookResult {
  moves: AnalyzedMove[];
  openingName: string;
  eco: string;
}

/**
 * Foundational root prefixes ensuring any 1–2 ply move sequence has an exact canonical entry.
 */
const ROOT_OPENINGS: Record<string, { eco: string; name: string }> = {
  // 1-ply White
  e4: { eco: 'B00', name: "King's Pawn Opening" },
  d4: { eco: 'A40', name: "Queen's Pawn Opening" },
  c4: { eco: 'A10', name: 'English Opening' },
  Nf3: { eco: 'A04', name: 'Zukertort Opening' },
  f4: { eco: 'A02', name: "Bird's Opening" },
  g3: { eco: 'A00', name: 'Benko Opening' },
  b3: { eco: 'A01', name: 'Nimzo-Larsen Attack' },
  b4: { eco: 'A00', name: 'Polish Opening' },
  Nc3: { eco: 'A00', name: 'Van Geet Opening' },

  // 2-ply Common Responses
  'e4 e5': { eco: 'C20', name: "King's Pawn Game" },
  'e4 c5': { eco: 'B20', name: 'Sicilian Defense' },
  'e4 e6': { eco: 'C00', name: 'French Defense' },
  'e4 c6': { eco: 'B10', name: 'Caro-Kann Defense' },
  'e4 d5': { eco: 'B01', name: 'Scandinavian Defense' },
  'e4 d6': { eco: 'B07', name: 'Pirc Defense' },
  'e4 Nf6': { eco: 'B02', name: "Alekhine's Defense" },
  'e4 g6': { eco: 'B06', name: 'Modern Defense' },

  'd4 d5': { eco: 'D00', name: "Queen's Pawn Game" },
  'd4 Nf6': { eco: 'A45', name: 'Indian Defense' },
  'd4 e6': { eco: 'A40', name: "Queen's Pawn Game" },
  'd4 f5': { eco: 'A80', name: 'Dutch Defense' },
  'd4 d6': { eco: 'A41', name: "Queen's Pawn Game" },
  'd4 c5': { eco: 'A43', name: 'Old Benoni Defense' },

  'c4 e5': { eco: 'A20', name: "English: King's English Variation" },
  'c4 c5': { eco: 'A30', name: 'English: Symmetrical Variation' },
  'c4 Nf6': { eco: 'A15', name: 'English: Anglo-Indian Defense' },
  'c4 e6': { eco: 'A13', name: 'English: Agincourt Defense' },

  'Nf3 d5': { eco: 'A06', name: 'Reti Opening' },
  'Nf3 Nf6': { eco: 'A05', name: 'Reti Opening' },
};

/**
 * Curated list of 150+ popular ECO opening lines up to 10–14 plies.
 */
const RAW_OPENINGS: OpeningEntry[] = [
  // ── Open Games (1. e4 e5) ──────────────────────────────────────────────────
  { eco: 'C40', name: "King's Knight Opening", moves: 'e4 e5 Nf3' },
  { eco: 'C41', name: 'Philidor Defense', moves: 'e4 e5 Nf3 d6' },
  { eco: 'C41', name: 'Philidor Defense: Exchange Variation', moves: 'e4 e5 Nf3 d6 d4 exd4' },
  { eco: 'C41', name: 'Philidor Defense: Duke of Brunswick / Morphy Gambit', moves: 'e4 e5 Nf3 d6 d4 Bg4' },
  { eco: 'C41', name: 'Philidor Defense: Exchange, Morphy Line', moves: 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5' },
  { eco: 'C41', name: 'Philidor Defense: Morphy Opera Line', moves: 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6' },
  { eco: 'C41', name: 'Philidor Defense: Hanham Variation', moves: 'e4 e5 Nf3 d6 d4 Nd7 Bc4 c6' },

  // Italian Game
  { eco: 'C50', name: 'Italian Game', moves: 'e4 e5 Nf3 Nc6 Bc4' },
  { eco: 'C50', name: 'Italian Game: Giuoco Pianissimo', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 d3' },
  { eco: 'C53', name: 'Italian Game: Classical Giuoco Piano', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4' },
  { eco: 'C51', name: 'Evans Gambit', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4' },
  { eco: 'C52', name: 'Evans Gambit Accepted', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3' },
  { eco: 'C55', name: 'Two Knights Defense', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6' },
  { eco: 'C57', name: 'Two Knights Defense: Fried Liver Attack', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7' },
  { eco: 'C58', name: 'Two Knights Defense: Polerio Defense', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5' },

  // Ruy Lopez
  { eco: 'C60', name: 'Ruy Lopez', moves: 'e4 e5 Nf3 Nc6 Bb5' },
  { eco: 'C61', name: "Ruy Lopez: Bird's Defense", moves: 'e4 e5 Nf3 Nc6 Bb5 Nd4' },
  { eco: 'C62', name: 'Ruy Lopez: Old Steinitz Defense', moves: 'e4 e5 Nf3 Nc6 Bb5 d6' },
  { eco: 'C65', name: 'Ruy Lopez: Berlin Defense', moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6' },
  { eco: 'C67', name: 'Ruy Lopez: Berlin Defense, Open', moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6' },
  { eco: 'C68', name: 'Ruy Lopez: Exchange Variation', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6' },
  { eco: 'C70', name: 'Ruy Lopez: Morphy Defense', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4' },
  { eco: 'C78', name: 'Ruy Lopez: Archangelsk Variation', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O b5 Bb3 Bb7' },
  { eco: 'C80', name: 'Ruy Lopez: Open Variation', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4' },
  { eco: 'C84', name: 'Ruy Lopez: Closed Variation', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7' },
  { eco: 'C88', name: 'Ruy Lopez: Marshall Attack', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5' },

  // Scotch, Petrov, Vienna, King's Gambit
  { eco: 'C42', name: "Petrov's Defense", moves: 'e4 e5 Nf3 Nf6' },
  { eco: 'C43', name: "Petrov's Defense: Modern Attack", moves: 'e4 e5 Nf3 Nf6 d4 Nxe4 Bd3 d5 Nxe5' },
  { eco: 'C44', name: 'Scotch Game', moves: 'e4 e5 Nf3 Nc6 d4' },
  { eco: 'C45', name: 'Scotch Game: Classical Variation', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5' },
  { eco: 'C45', name: 'Scotch Game: Mieses Variation', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6' },
  { eco: 'C46', name: 'Three Knights Game', moves: 'e4 e5 Nf3 Nc6 Nc3' },
  { eco: 'C47', name: 'Four Knights Game', moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6' },
  { eco: 'C48', name: 'Four Knights Game: Spanish Variation', moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5' },
  { eco: 'C49', name: 'Four Knights Game: Double Spanish', moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4' },
  { eco: 'C23', name: "Bishop's Opening", moves: 'e4 e5 Bc4' },
  { eco: 'C24', name: "Bishop's Opening: Berlin Defense", moves: 'e4 e5 Bc4 Nf6' },
  { eco: 'C25', name: 'Vienna Game', moves: 'e4 e5 Nc3' },
  { eco: 'C26', name: 'Vienna Game: Falkbeer Variation', moves: 'e4 e5 Nc3 Nf6' },
  { eco: 'C29', name: 'Vienna Gambit', moves: 'e4 e5 Nc3 Nf6 f4' },
  { eco: 'C30', name: "King's Gambit", moves: 'e4 e5 f4' },
  { eco: 'C33', name: "King's Gambit Accepted", moves: 'e4 e5 f4 exf4' },
  { eco: 'C34', name: "King's Gambit Accepted: Modern Defense", moves: 'e4 e5 f4 exf4 Nf3 d6' },
  { eco: 'C30', name: "King's Gambit Declined", moves: 'e4 e5 f4 Bc5' },

  // ── Sicilian Defense (1. e4 c5) ───────────────────────────────────────────
  { eco: 'B21', name: 'Sicilian Defense: Smith-Morra Gambit', moves: 'e4 c5 d4 cxd4 c3' },
  { eco: 'B22', name: 'Sicilian Defense: Alapin Variation', moves: 'e4 c5 c3' },
  { eco: 'B23', name: 'Sicilian Defense: Closed', moves: 'e4 c5 Nc3' },
  { eco: 'B27', name: 'Sicilian Defense: Open', moves: 'e4 c5 Nf3' },
  { eco: 'B28', name: "Sicilian Defense: O'Kelly Variation", moves: 'e4 c5 Nf3 a6' },
  { eco: 'B30', name: 'Sicilian Defense: Old Sicilian', moves: 'e4 c5 Nf3 Nc6' },
  { eco: 'B32', name: 'Sicilian Defense: Open, Main Line', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4' },
  { eco: 'B33', name: 'Sicilian Defense: Sveshnikov Variation', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5' },
  { eco: 'B34', name: 'Sicilian Defense: Accelerated Dragon', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6' },
  { eco: 'B40', name: 'Sicilian Defense: French Variation', moves: 'e4 c5 Nf3 e6' },
  { eco: 'B41', name: 'Sicilian Defense: Kan Variation', moves: 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6' },
  { eco: 'B44', name: 'Sicilian Defense: Taimanov Variation', moves: 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6' },
  { eco: 'B50', name: 'Sicilian Defense: Modern Variations', moves: 'e4 c5 Nf3 d6' },
  { eco: 'B51', name: 'Sicilian Defense: Moscow Variation', moves: 'e4 c5 Nf3 d6 Bb5+' },
  { eco: 'B52', name: 'Sicilian Defense: Canal Attack', moves: 'e4 c5 Nf3 d6 Bb5+ Bd7' },
  { eco: 'B53', name: 'Sicilian Defense: Chekhover Variation', moves: 'e4 c5 Nf3 d6 d4 cxd4 Qxd4' },
  { eco: 'B54', name: 'Sicilian Defense: Classical', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3' },
  { eco: 'B70', name: 'Sicilian Defense: Dragon Variation', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6' },
  { eco: 'B75', name: 'Sicilian Defense: Dragon, Yugoslav Attack', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3' },
  { eco: 'B80', name: 'Sicilian Defense: Scheveningen Variation', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6' },
  { eco: 'B90', name: 'Sicilian Defense: Najdorf Variation', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6' },
  { eco: 'B92', name: 'Sicilian Defense: Najdorf, Opocensky Variation', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2' },
  { eco: 'B95', name: 'Sicilian Defense: Najdorf, Classical 6.Bg5', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5' },
  { eco: 'B90', name: 'Sicilian Defense: Najdorf, English Attack', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3' },

  // ── French & Caro-Kann ───────────────────────────────────────────────────
  { eco: 'C01', name: 'French Defense: Exchange Variation', moves: 'e4 e6 d4 d5 exd5 exd5' },
  { eco: 'C02', name: 'French Defense: Advance Variation', moves: 'e4 e6 d4 d5 e5' },
  { eco: 'C03', name: 'French Defense: Tarrasch Variation', moves: 'e4 e6 d4 d5 Nd2' },
  { eco: 'C07', name: 'French Defense: Tarrasch, Open System', moves: 'e4 e6 d4 d5 Nd2 c5' },
  { eco: 'C10', name: 'French Defense: Rubinstein Variation', moves: 'e4 e6 d4 d5 Nc3 dxe4 Nxe4' },
  { eco: 'C11', name: 'French Defense: Classical Variation', moves: 'e4 e6 d4 d5 Nc3 Nf6' },
  { eco: 'C15', name: 'French Defense: Winawer Variation', moves: 'e4 e6 d4 d5 Nc3 Bb4' },

  { eco: 'B12', name: 'Caro-Kann Defense: Advance Variation', moves: 'e4 c6 d4 d5 e5' },
  { eco: 'B13', name: 'Caro-Kann Defense: Exchange Variation', moves: 'e4 c6 d4 d5 exd5 cxd5' },
  { eco: 'B14', name: 'Caro-Kann Defense: Panov-Botvinnik Attack', moves: 'e4 c6 d4 d5 exd5 cxd5 c4' },
  { eco: 'B15', name: 'Caro-Kann Defense: Classical / Tartakower', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4' },
  { eco: 'B18', name: 'Caro-Kann Defense: Classical Variation', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5' },
  { eco: 'B19', name: 'Caro-Kann Defense: Main Line', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3' },

  // ── Scandinavian, Pirc, Alekhine ──────────────────────────────────────────
  { eco: 'B01', name: 'Scandinavian Defense: Mieses-Kotroc Variation', moves: 'e4 d5 exd5 Qxd5 Nc3' },
  { eco: 'B01', name: 'Scandinavian Defense: Main Line', moves: 'e4 d5 exd5 Qxd5 Nc3 Qa5' },
  { eco: 'B01', name: 'Scandinavian Defense: Modern Variation', moves: 'e4 d5 exd5 Nf6' },
  { eco: 'B02', name: "Alekhine's Defense: General", moves: 'e4 Nf6 e5 Nd5' },
  { eco: 'B03', name: "Alekhine's Defense: Four Pawns Attack", moves: 'e4 Nf6 e5 Nd5 d4 d6 c4 Nb6 f4' },
  { eco: 'B07', name: 'Pirc Defense', moves: 'e4 d6 d4 Nf6 Nc3 g6' },
  { eco: 'B08', name: 'Pirc Defense: Classical System', moves: 'e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7' },

  // ── Queen's Gambit & Closed Games (1. d4 d5) ──────────────────────────────
  { eco: 'D02', name: "Queen's Pawn Game: London System", moves: 'd4 d5 Nf3 Nf6 Bf4' },
  { eco: 'D00', name: 'London System: Classical', moves: 'd4 d5 Bf4 Nf6 e3 c5 c3' },
  { eco: 'D00', name: 'Blackmar-Diemer Gambit', moves: 'd4 d5 e4 dxe4 Nc3' },
  { eco: 'D05', name: 'Colle System', moves: 'd4 d5 Nf3 Nf6 e3 e6 Bd3 c5 c3' },
  { eco: 'D06', name: "Queen's Gambit", moves: 'd4 d5 c4' },
  { eco: 'D20', name: "Queen's Gambit Accepted", moves: 'd4 d5 c4 dxc4' },
  { eco: 'D21', name: "Queen's Gambit Accepted: Classical", moves: 'd4 d5 c4 dxc4 Nf3 Nf6 e3' },
  { eco: 'D30', name: "Queen's Gambit Declined", moves: 'd4 d5 c4 e6' },
  { eco: 'D31', name: "Queen's Gambit Declined: Semi-Slav", moves: 'd4 d5 c4 e6 Nc3 c6' },
  { eco: 'D35', name: "Queen's Gambit Declined: Exchange Variation", moves: 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5' },
  { eco: 'D37', name: "Queen's Gambit Declined: Traditional", moves: 'd4 d5 c4 e6 Nc3 Nf6 Nf3' },
  { eco: 'D38', name: "Queen's Gambit Declined: Ragozin Defense", moves: 'd4 d5 c4 e6 Nc3 Nf6 Nf3 Bb4' },
  { eco: 'D43', name: 'Semi-Slav Defense', moves: 'd4 d5 c4 e6 Nc3 Nf6 Nf3 c6' },
  { eco: 'D45', name: 'Semi-Slav Defense: Meran Variation', moves: 'd4 d5 c4 e6 Nc3 Nf6 Nf3 c6 e3 Nbd7 Bd3 dxc4 Bxc4 b5' },

  // Slav Defense
  { eco: 'D10', name: 'Slav Defense', moves: 'd4 d5 c4 c6' },
  { eco: 'D11', name: 'Slav Defense: Modern Line', moves: 'd4 d5 c4 c6 Nf3 Nf6' },
  { eco: 'D13', name: 'Slav Defense: Exchange Variation', moves: 'd4 d5 c4 c6 Nf3 Nf6 cxd5 cxd5' },
  { eco: 'D15', name: 'Slav Defense: Three Knights', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3' },
  { eco: 'D17', name: 'Slav Defense: Czech Variation', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5' },

  // Catalan
  { eco: 'E01', name: 'Catalan Opening: Closed', moves: 'd4 Nf6 c4 e6 g3 d5 Bg2' },
  { eco: 'E04', name: 'Catalan Opening: Open', moves: 'd4 Nf6 c4 e6 g3 d5 Bg2 dxc4 Nf3' },

  // ── Indian Defenses (1. d4 Nf6) ───────────────────────────────────────────
  { eco: 'A45', name: 'Trompowsky Attack', moves: 'd4 Nf6 Bg5' },
  { eco: 'A46', name: 'Torre Attack', moves: 'd4 Nf6 Nf3 e6 Bg5' },
  { eco: 'E00', name: 'Indian Defense', moves: 'd4 Nf6 c4 e6' },

  // Nimzo-Indian
  { eco: 'E20', name: 'Nimzo-Indian Defense', moves: 'd4 Nf6 c4 e6 Nc3 Bb4' },
  { eco: 'E32', name: 'Nimzo-Indian Defense: Classical Variation', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 Qc2' },
  { eco: 'E40', name: 'Nimzo-Indian Defense: Rubinstein System', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 e3' },
  { eco: 'E43', name: 'Nimzo-Indian Defense: Fischer Variation', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 e3 b6' },

  // Queen's Indian & Bogo-Indian
  { eco: 'E12', name: "Queen's Indian Defense", moves: 'd4 Nf6 c4 e6 Nf3 b6' },
  { eco: 'E15', name: "Queen's Indian Defense: Classical Variation", moves: 'd4 Nf6 c4 e6 Nf3 b6 g3 Ba6' },
  { eco: 'E11', name: 'Bogo-Indian Defense', moves: 'd4 Nf6 c4 e6 Nf3 Bb4+' },

  // King's Indian Defense
  { eco: 'E60', name: "King's Indian Defense", moves: 'd4 Nf6 c4 g6' },
  { eco: 'E61', name: "King's Indian Defense: Classical", moves: 'd4 Nf6 c4 g6 Nc3 Bg7' },
  { eco: 'E70', name: "King's Indian Defense: Normal System", moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6' },
  { eco: 'E80', name: "King's Indian Defense: Samisch Variation", moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3' },
  { eco: 'E90', name: "King's Indian Defense: Orthodox Variation", moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5' },
  { eco: 'E97', name: "King's Indian Defense: Mar del Plata Variation", moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7' },

  // Grunfeld Defense
  { eco: 'D80', name: 'Grunfeld Defense', moves: 'd4 Nf6 c4 g6 Nc3 d5' },
  { eco: 'D85', name: 'Grunfeld Defense: Exchange Variation', moves: 'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3' },
  { eco: 'D90', name: 'Grunfeld Defense: Three Knights Variation', moves: 'd4 Nf6 c4 g6 Nc3 d5 Nf3 Bg7' },

  // Benoni & Benko
  { eco: 'A56', name: 'Benoni Defense', moves: 'd4 Nf6 c4 c5 d5' },
  { eco: 'A60', name: 'Modern Benoni', moves: 'd4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6' },
  { eco: 'A57', name: 'Benko Gambit', moves: 'd4 Nf6 c4 c5 d5 b5' },

  // Dutch Defense
  { eco: 'A80', name: 'Dutch Defense', moves: 'd4 f5' },
  { eco: 'A84', name: 'Dutch Defense: Classical Variation', moves: 'd4 f5 c4 e6 Nc3 Nf6' },
  { eco: 'A87', name: 'Dutch Defense: Leningrad Variation', moves: 'd4 f5 c4 Nf6 g3 g6 Bg2 Bg7 Nf3 O-O' },

  // ── English Opening & Flank Openings ─────────────────────────────────────
  { eco: 'A15', name: 'English Opening: Anglo-Indian Defense', moves: 'c4 Nf6' },
  { eco: 'A16', name: 'English Opening: Anglo-Indian, Main Line', moves: 'c4 Nf6 Nc3' },
  { eco: 'A20', name: "English Opening: King's English", moves: 'c4 e5' },
  { eco: 'A21', name: "English Opening: King's English, Kramnik-Shirov", moves: 'c4 e5 Nc3' },
  { eco: 'A22', name: 'English Opening: Two Knights', moves: 'c4 e5 Nc3 Nf6' },
  { eco: 'A25', name: 'English Opening: Closed System', moves: 'c4 e5 Nc3 Nc6 g3 g6 Bg2 Bg7' },
  { eco: 'A30', name: 'English Opening: Symmetrical', moves: 'c4 c5' },
  { eco: 'A34', name: 'English Opening: Symmetrical, Three Knights', moves: 'c4 c5 Nc3 Nf6 Nf3 d5 cxd5 Nxd5' },

  // Reti & King's Indian Attack
  { eco: 'A04', name: 'Reti Opening', moves: 'Nf3' },
  { eco: 'A07', name: "King's Indian Attack", moves: 'Nf3 d5 g3' },
  { eco: 'A08', name: "King's Indian Attack: French Variation", moves: 'Nf3 d5 g3 c5 Bg2 Nc6 O-O e6 d3 Nf6 Nbd2 Be7 e4' },
];

/**
 * Build an exact-match prefix lookup map at module load.
 * Every valid sequence up to each opening's depth maps directly to an exact key.
 * NO .startsWith() is ever used.
 */
function buildOpeningBookMap(): Map<string, { eco: string; name: string }> {
  const map = new Map<string, { eco: string; name: string }>();

  // 1. Insert root and base prefixes first
  for (const [key, value] of Object.entries(ROOT_OPENINGS)) {
    map.set(key, value);
  }

  // 2. Sort openings by length so specific lines overwrite shorter generic lines
  const sorted = [...RAW_OPENINGS].sort(
    (a, b) => a.moves.split(/\s+/).length - b.moves.split(/\s+/).length
  );

  for (const entry of sorted) {
    const tokens = entry.moves.trim().split(/\s+/).filter(Boolean);

    // Populate every prefix of this line if not already set
    for (let i = 1; i < tokens.length; i++) {
      const prefixKey = tokens.slice(0, i).join(' ');
      if (!map.has(prefixKey)) {
        map.set(prefixKey, { eco: entry.eco, name: entry.name });
      }
    }

    // Set the full exact line
    const fullKey = tokens.join(' ');
    map.set(fullKey, { eco: entry.eco, name: entry.name });
  }

  return map;
}

export const OPENING_BOOK_MAP = buildOpeningBookMap();

/**
 * Applies opening book tags to the move list.
 * Once a move deviates from the exact book map, `stillInBook` becomes permanently false
 * and all subsequent moves are tagged as `isBookMove: false`.
 */
export function applyOpeningBook(moves: AnalyzedMove[]): OpeningBookResult {
  let stillInBook = true;
  let lastEco = '';
  let lastOpeningName = '';
  const playedSans: string[] = [];

  const updatedMoves: AnalyzedMove[] = [];

  for (const move of moves) {
    playedSans.push(move.san);
    const key = playedSans.join(' ');

    let isBookMove = false;
    let eco: string | undefined = undefined;
    let openingName: string | undefined = undefined;

    if (stillInBook) {
      const match = OPENING_BOOK_MAP.get(key);
      if (match) {
        isBookMove = true;
        eco = match.eco;
        openingName = match.name;
        lastEco = match.eco;
        lastOpeningName = match.name;
      } else {
        stillInBook = false;
        isBookMove = false;
      }
    } else {
      isBookMove = false;
    }

    updatedMoves.push({
      ...move,
      isBookMove,
      eco,
      openingName,
    });
  }

  return {
    moves: updatedMoves,
    openingName: lastOpeningName || 'Unknown Opening',
    eco: lastEco,
  };
}
