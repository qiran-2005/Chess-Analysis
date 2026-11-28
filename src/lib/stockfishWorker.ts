import { Chess } from 'chess.js';
import { EngineLine, ParsedGame } from '@/types/chess';

export interface AnalysisProgress {
  completed: number;
  total: number;
}

export interface AnalyzeGameOptions {
  depth?: number;
  onProgress?: (progress: AnalysisProgress) => void;
  signal?: AbortSignal;
}

/**
 * Pure client-side Stockfish 19 WASM Worker wrapper.
 * Evaluates positions with MultiPV 2 and normalizes all scores to White's perspective.
 */
export class StockfishService {
  private worker: Worker | null = null;
  private isReady = false;
  private initPromise: Promise<void> | null = null;
  private activeResolver: ((lines: EngineLine[]) => void) | null = null;
  private activeRejecter: ((err: Error) => void) | null = null;
  private currentLines: Map<number, EngineLine> = new Map();
  private isBlackToMove = false;

  public async init(): Promise<void> {
    if (typeof window === 'undefined') {
      return;
    }
    if (this.isReady && this.worker) {
      return;
    }
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = new Promise<void>((resolve, reject) => {
      try {
        const worker = new Worker('/stockfish/stockfish-19-lite-single.js');
        this.worker = worker;

        let uciOk = false;

        worker.onmessage = (e: MessageEvent) => {
          const raw = typeof e.data === 'string' ? e.data : '';
          const msg = raw.trim();
          if (!msg) return;

          // Initialization handshake
          if (!uciOk) {
            if (msg === 'uciok') {
              uciOk = true;
              worker.postMessage('setoption name MultiPV value 2');
              worker.postMessage('isready');
            }
            return;
          }

          if (!this.isReady) {
            if (msg === 'readyok') {
              this.isReady = true;
              resolve();
            }
            return;
          }

          // Search info output
          if (msg.startsWith('info ') && this.activeResolver) {
            // Ignore lowerbound / upperbound lines
            if (!msg.includes(' lowerbound') && !msg.includes(' upperbound')) {
              const line = this.parseInfoLine(msg, this.isBlackToMove);
              if (line) {
                this.currentLines.set(line.multipv, line);
              }
            }
            return;
          }

          // Search completed
          if (msg.startsWith('bestmove ') && this.activeResolver) {
            const sorted = Array.from(this.currentLines.values()).sort(
              (a, b) => a.multipv - b.multipv
            );

            // Fallback if no full info line was captured
            if (sorted.length === 0) {
              const parts = msg.split(/\s+/);
              const bestMove = parts[1] && parts[1] !== '(none)' ? parts[1] : '';
              sorted.push({
                multipv: 1,
                scoreCp: 0,
                scoreMate: null,
                bestMoveUci: bestMove,
                pv: bestMove ? [bestMove] : [],
              });
            }

            const resolveActive = this.activeResolver;
            this.activeResolver = null;
            this.activeRejecter = null;
            resolveActive(sorted);
          }
        };

        worker.onerror = (err) => {
          const error = new Error(`Stockfish Worker Error: ${err.message || 'Unknown worker error'}`);
          if (this.activeRejecter) {
            this.activeRejecter(error);
            this.activeResolver = null;
            this.activeRejecter = null;
          }
          reject(error);
        };

        // Start handshake
        worker.postMessage('uci');
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Failed to create Stockfish worker'));
      }
    });

    return this.initPromise;
  }

  /**
   * Evaluates a single FEN position up to the requested depth.
   * Handles checkmate / draw terminal positions immediately via chess.js.
   */
  public async evaluatePosition(
    fen: string,
    depth = 14,
    signal?: AbortSignal
  ): Promise<EngineLine[]> {
    // 1. Terminal position guard (critical)
    const chess = new Chess(fen);
    if (chess.isCheckmate()) {
      return [
        {
          multipv: 1,
          scoreCp: null,
          // White won: mate is positive; Black won: mate is negative
          scoreMate: chess.turn() === 'b' ? 1 : -1,
          bestMoveUci: '',
          pv: [],
        },
      ];
    }

    if (chess.isDraw()) {
      return [
        {
          multipv: 1,
          scoreCp: 0,
          scoreMate: null,
          bestMoveUci: '',
          pv: [],
        },
      ];
    }

    if (signal?.aborted) {
      throw new Error('Analysis aborted');
    }

    await this.init();

    if (!this.worker) {
      throw new Error('Stockfish worker not available');
    }

    // Set side-to-move for White-perspective normalization
    this.isBlackToMove = fen.split(' ')[1] === 'b';
    this.currentLines.clear();

    return new Promise<EngineLine[]>((resolve, reject) => {
      this.activeResolver = resolve;
      this.activeRejecter = reject;

      const onAbort = () => {
        this.stop();
        if (this.activeRejecter) {
          this.activeRejecter(new Error('Analysis aborted'));
          this.activeResolver = null;
          this.activeRejecter = null;
        }
      };

      if (signal) {
        signal.addEventListener('abort', onAbort, { once: true });
      }

      this.worker!.postMessage(`position fen ${fen}`);
      this.worker!.postMessage(`go depth ${depth}`);
    });
  }

  /**
   * Analyzes all unique positions in a game (initial FEN + each move's fenAfter).
   * Total evaluations = moves.length + 1.
   */
  public async analyzeGamePositions(
    parsedGame: ParsedGame,
    options: AnalyzeGameOptions = {}
  ): Promise<EngineLine[][]> {
    const { depth = 14, onProgress, signal } = options;

    const positions: string[] = [
      parsedGame.initialFen,
      ...parsedGame.moves.map((m) => m.fenAfter),
    ];

    const results: EngineLine[][] = [];

    for (let i = 0; i < positions.length; i++) {
      if (signal?.aborted) {
        throw new Error('Analysis aborted');
      }

      const lines = await this.evaluatePosition(positions[i], depth, signal);
      results.push(lines);

      if (onProgress) {
        onProgress({
          completed: i + 1,
          total: positions.length,
        });
      }
    }

    return results;
  }

  /**
   * Parses an UCI info line and normalizes score to White's perspective.
   */
  private parseInfoLine(line: string, isBlackToMove: boolean): EngineLine | null {
    // MultiPV
    const multipvMatch = line.match(/\bmultipv\s+(\d+)\b/);
    const multipv = multipvMatch ? parseInt(multipvMatch[1], 10) : 1;

    // Scores
    const cpMatch = line.match(/\bscore\s+cp\s+(-?\d+)\b/);
    const mateMatch = line.match(/\bscore\s+mate\s+(-?\d+)\b/);

    if (!cpMatch && !mateMatch) return null;

    let scoreCp: number | null = null;
    let scoreMate: number | null = null;

    if (cpMatch) {
      const rawCp = parseInt(cpMatch[1], 10);
      scoreCp = isBlackToMove ? -rawCp : rawCp;
    } else if (mateMatch) {
      const rawMate = parseInt(mateMatch[1], 10);
      scoreMate = isBlackToMove ? -rawMate : rawMate;
    }

    // PV
    const pvIndex = line.indexOf(' pv ');
    let pv: string[] = [];
    let bestMoveUci = '';

    if (pvIndex !== -1) {
      const pvStr = line.substring(pvIndex + 4).trim();
      pv = pvStr.split(/\s+/).filter(Boolean);
      bestMoveUci = pv[0] || '';
    }

    return {
      multipv,
      scoreCp,
      scoreMate,
      bestMoveUci,
      pv,
    };
  }

  public stop(): void {
    if (this.worker) {
      this.worker.postMessage('stop');
    }
  }

  public terminate(): void {
    if (this.worker) {
      try {
        this.worker.postMessage('quit');
        this.worker.terminate();
      } catch {}
      this.worker = null;
      this.isReady = false;
      this.initPromise = null;
      this.activeResolver = null;
      this.activeRejecter = null;
    }
  }
}

// Global singleton instance for easy reuse across component renders
let globalStockfish: StockfishService | null = null;

export function getStockfishService(): StockfishService {
  if (!globalStockfish) {
    globalStockfish = new StockfishService();
  }
  return globalStockfish;
}

/**
 * Format an engine line's score into Chess.com-style text (e.g. "+1.45", "-0.30", "M2", "-M1").
 */
export function formatEngineScore(line?: EngineLine | null): string {
  if (!line) return '0.0';
  if (line.scoreMate !== null) {
    if (line.scoreMate > 0) return `M${line.scoreMate}`;
    if (line.scoreMate < 0) return `-M${Math.abs(line.scoreMate)}`;
    return '0.0';
  }
  if (line.scoreCp !== null) {
    const pawns = (line.scoreCp / 100).toFixed(2);
    if (line.scoreCp > 0) return `+${pawns}`;
    return pawns;
  }
  return '0.0';
}
