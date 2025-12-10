# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Zenbot is a command-line cryptocurrency trading bot using Node.js and MongoDB. It supports automated technical-analysis-based trading with backtesting simulation capabilities. **Note: This project is no longer actively maintained.**

Currently only supports the GDAX (Coinbase) exchange - other exchanges have been removed.

## Common Commands

```bash
# Install dependencies
npm install

# Run linting
npm run lint
npm run lint-fix    # Auto-fix lint errors

# Run tests
npm test                           # Run all tests
jasmine test/path/to/file.test.js  # Run single test file

# Trading commands (requires MongoDB running)
./zenbot.sh trade [selector] [--paper]  # Live/paper trading
./zenbot.sh sim [selector]              # Run backtest simulation
./zenbot.sh backfill <selector> --days <n>  # Fetch historical data
./zenbot.sh list-selectors              # List available trading pairs
./zenbot.sh list-strategies             # List available strategies
./zenbot.sh buy <selector>              # Manual buy
./zenbot.sh sell <selector>             # Manual sell
./zenbot.sh balance <selector>          # Check balance
```

## Architecture

### Entry Points
- `zenbot.sh` / `zenbot.js` - Main CLI entry point using Commander.js
- `boot.js` - Bootstrap: loads configuration, connects to MongoDB

### Configuration
- `conf-sample.js` - Default configuration with all options (copy to `conf.js`)
- Configuration loads in order: `conf-sample.js` → `conf.js` → `--conf` file override
- Exchange API keys and MongoDB settings configured via environment variables or `conf.js`

### Core Components
- `lib/engine.js` - Trading engine: handles trade execution, balance sync, signal processing
- `commands/` - CLI commands (trade, sim, backfill, buy, sell, balance)
- `lib/services/` - Database services (collection-service, trades-service, exchange-service)

### Extension System
- `extensions/exchanges/` - Exchange implementations (only `gdax/` and `sim/` remain)
- `extensions/strategies/` - Trading strategies (40+ strategies like trend_ema, macd, rsi, bollinger)
- `extensions/notifiers/` - Notification services (slack, telegram, discord, etc.)
- `extensions/output/` - Output handlers (API server)

### Strategy Structure
Each strategy in `extensions/strategies/<name>/strategy.js` exports:
- `name` - Strategy identifier
- `description` - Human-readable description
- `getOptions()` - Define strategy-specific CLI options
- `calculate(s)` - Calculate indicators each period
- `onPeriod(s, cb)` - Generate buy/sell signals
- `onReport(s)` - Format console output columns
- `phenotypes` - Genetic algorithm optimization ranges

### Selector Format
Selectors specify exchange and trading pair: `{exchange}.{asset}-{currency}`
Example: `gdax.BTC-USD`, `gdax.ETH-USD`

## Code Style

- ESLint configured with 2-space indentation, single quotes, no semicolons
- Unix line endings required
- ES6+ features supported (ES2017)

## Key Dependencies

- MongoDB 6.x for trade data storage
- Technical analysis: talib, tulind, bollinger-bands, convnetjs
- Web UI: Express, EJS templates, ECharts for visualization
- Real-time: WebSocket (ws) for exchange feeds
