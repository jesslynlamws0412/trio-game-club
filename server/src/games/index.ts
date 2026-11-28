import type { GameCtx, GameEngine } from './types.js';
import { UndercoverGame } from './undercover.js';
import { QuizGame } from './quiz.js';
import { TurtleSoupGame } from './turtlesoup.js';
import { DrawGame } from './draw.js';
import { CardsGame } from './cards.js';
import { WerewolfGame } from './werewolf.js';
import { DetectiveGame } from './detective.js';
import { MonopolyGame } from './monopoly.js';
import { PickGame } from './pick.js';
import { DiceGame } from './dice.js';
import { NumberGame } from './number.js';
import { BombGame } from './bomb.js';
import { AuctionGame } from './auction.js';
import { RelayGame } from './relay.js';
import { ReversiGame } from './reversi.js';
import { SlideGame } from './slide.js';
import { Game2048 } from './g2048.js';
import { MinesGame } from './mines.js';
import { SudokuGame } from './sudoku.js';
import { MemChallengeGame } from './memchallenge.js';
import { MazeGame } from './maze.js';
import { WhackGame } from './whack.js';
import { SnakeGame } from './snake.js';
import { StroopGame } from './stroop.js';
import { MemoryGame } from './memory.js';
import { RpsGame } from './rps.js';
import { IdiomGame } from './idiom.js';
import { TruthGame } from './truth.js';
import { ReactionGame } from './reaction.js';
import { BoardGame } from './board.js';
import { TabooGame } from './taboo.js';
import { SnakesGame } from './snakes.js';
import { LudoGame } from './ludo.js';
import { MillionaireGame } from './millionaire.js';
import { LiarGame } from './liar.js';
import { UnoGame } from './uno.js';
import { ScrabbleGame } from './scrabble.js';
import { JengaGame } from './jenga.js';
import { BowlingGame } from './bowling.js';
import { BasketballGame } from './basketball.js';
import { SheepGame } from './sheep.js';
import { QUIZ_GAMES } from '../bank/games.js';

const factories: Record<string, (ctx: GameCtx) => GameEngine> = {
  undercover: (c) => new UndercoverGame(c),
  turtlesoup: (c) => new TurtleSoupGame(c),
  draw: (c) => new DrawGame(c),
  cards: (c) => new CardsGame(c),
  werewolf: (c) => new WerewolfGame(c),
  detective: (c) => new DetectiveGame(c),
  monopoly: (c) => new MonopolyGame(c),
  likely: (c) => new PickGame(c, 'likely'),
  tacit: (c) => new PickGame(c, 'tacit'),
  dice: (c) => new DiceGame(c),
  number: (c) => new NumberGame(c),
  bomb: (c) => new BombGame(c),
  auction: (c) => new AuctionGame(c),
  relay: (c) => new RelayGame(c),
  reversi: (c) => new ReversiGame(c),
  slide: (c) => new SlideGame(c),
  g2048: (c) => new Game2048(c),
  mines: (c) => new MinesGame(c),
  sudoku: (c) => new SudokuGame(c),
  digits: (c) => new MemChallengeGame(c, 'digits'),
  pattern: (c) => new MemChallengeGame(c, 'pattern'),
  simon: (c) => new MemChallengeGame(c, 'simon'),
  maze: (c) => new MazeGame(c),
  whack: (c) => new WhackGame(c),
  snake: (c) => new SnakeGame(c),
  stroop: (c) => new StroopGame(c),
  memory: (c) => new MemoryGame(c),
  truefalse: (c) => new PickGame(c, 'truefalse'),
  rps: (c) => new RpsGame(c),
  idiom: (c) => new IdiomGame(c),
  truth: (c) => new TruthGame(c),
  reaction: (c) => new ReactionGame(c),
  tictactoe: (c) => new BoardGame(c, 'tictactoe'),
  gomoku: (c) => new BoardGame(c, 'gomoku'),
  taboo: (c) => new TabooGame(c),
  snakes: (c) => new SnakesGame(c),
  ludo: (c) => new LudoGame(c),
  millionaire: (c) => new MillionaireGame(c),
  liar: (c) => new LiarGame(c),
  uno: (c) => new UnoGame(c),
  scrabble: (c) => new ScrabbleGame(c),
  jenga: (c) => new JengaGame(c),
  bowling: (c) => new BowlingGame(c),
  basketball: (c) => new BasketballGame(c),
  sheep: (c) => new SheepGame(c),
};

// 所有题库类游戏共用一个引擎，只是题库筛选条件不同
for (const cfg of QUIZ_GAMES) factories[cfg.id] = (c) => new QuizGame(c, cfg);

/** 返回 null 表示该游戏尚未实现 */
export function createEngine(gameId: string, ctx: GameCtx): GameEngine | null {
  return factories[gameId]?.(ctx) ?? null;
}
