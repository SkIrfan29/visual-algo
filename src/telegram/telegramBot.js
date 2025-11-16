/**
 * Telegram Bot for Kill Switch Control
 * Allows remote control of kill switch and monitoring via Telegram
 */

import killSwitch from '../utils/killSwitch.js';
import safetyLimits from '../utils/safetyLimits.js';
import brokerManager from '../utils/brokerAPI.js';

class TelegramBot {
  constructor(token, allowedChatIds = []) {
    this.token = token;
    this.allowedChatIds = new Set(allowedChatIds);
    this.isRunning = false;
    this.lastUpdateId = 0;
    this.pollingInterval = null;
  }

  /**
   * Start the bot (polling mode)
   */
  start() {
    if (this.isRunning) {
      console.log('Bot is already running');
      return;
    }

    this.isRunning = true;
    console.log('🤖 Telegram bot started');

    // Poll for updates every 2 seconds
    this.pollingInterval = setInterval(() => {
      this.getUpdates();
    }, 2000);
  }

  /**
   * Stop the bot
   */
  stop() {
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
      this.pollingInterval = null;
    }

    this.isRunning = false;
    console.log('🤖 Telegram bot stopped');
  }

  /**
   * Check if chat ID is allowed
   */
  isAuthorized(chatId) {
    // If no specific chat IDs configured, allow all
    if (this.allowedChatIds.size === 0) {
      return true;
    }

    return this.allowedChatIds.has(chatId.toString());
  }

  /**
   * Get updates from Telegram
   */
  async getUpdates() {
    try {
      const response = await fetch(
        `https://api.telegram.org/bot${this.token}/getUpdates?offset=${this.lastUpdateId + 1}&timeout=30`
      );

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      if (data.ok && data.result.length > 0) {
        for (const update of data.result) {
          this.lastUpdateId = update.update_id;
          await this.handleUpdate(update);
        }
      }
    } catch (error) {
      console.error('Error getting updates:', error);
    }
  }

  /**
   * Handle incoming update
   */
  async handleUpdate(update) {
    if (!update.message || !update.message.text) {
      return;
    }

    const chatId = update.message.chat.id;
    const text = update.message.text.trim();

    // Check authorization
    if (!this.isAuthorized(chatId)) {
      await this.sendMessage(chatId, '⛔ Unauthorized. Your chat ID is not in the allowed list.');
      console.warn(`Unauthorized access attempt from chat ID: ${chatId}`);
      return;
    }

    // Handle commands
    if (text.startsWith('/')) {
      await this.handleCommand(chatId, text);
    }
  }

  /**
   * Handle bot commands
   */
  async handleCommand(chatId, command) {
    const [cmd, ...args] = command.split(' ');

    switch (cmd.toLowerCase()) {
      case '/start':
      case '/help':
        await this.handleHelp(chatId);
        break;

      case '/killswitch':
      case '/kill':
        await this.handleKillSwitchToggle(chatId, args);
        break;

      case '/activate':
        await this.handleActivateKillSwitch(chatId, args);
        break;

      case '/deactivate':
        await this.handleDeactivateKillSwitch(chatId);
        break;

      case '/status':
        await this.handleStatus(chatId);
        break;

      case '/safety':
        await this.handleSafetyStats(chatId);
        break;

      case '/positions':
        await this.handlePositions(chatId);
        break;

      case '/pnl':
        await this.handlePnL(chatId);
        break;

      case '/chatid':
        await this.sendMessage(chatId, `Your Chat ID: <code>${chatId}</code>`, 'HTML');
        break;

      default:
        await this.sendMessage(chatId, `Unknown command: ${cmd}\n\nUse /help to see available commands.`);
    }
  }

  /**
   * Handle /help command
   */
  async handleHelp(chatId) {
    const helpText = `
🤖 <b>Trading Bot Commands</b>

<b>Kill Switch Control:</b>
/activate [reason] - Activate kill switch (blocks all orders)
/deactivate - Deactivate kill switch
/killswitch - Toggle kill switch on/off

<b>Monitoring:</b>
/status - Show kill switch and system status
/safety - View safety limits and daily stats
/positions - Show current open positions
/pnl - Show today's P&L summary

<b>Utility:</b>
/chatid - Get your Telegram chat ID
/help - Show this help message

<i>⚠️ Kill switch prevents all order execution when active</i>
    `;

    await this.sendMessage(chatId, helpText.trim(), 'HTML');
  }

  /**
   * Toggle kill switch
   */
  async handleKillSwitchToggle(chatId, args) {
    if (killSwitch.isEnabled()) {
      await this.handleDeactivateKillSwitch(chatId);
    } else {
      await this.handleActivateKillSwitch(chatId, args);
    }
  }

  /**
   * Activate kill switch
   */
  async handleActivateKillSwitch(chatId, args) {
    const reason = args.join(' ') || 'Telegram bot activation';

    killSwitch.activate(reason);

    const message = `
🔴 <b>KILL SWITCH ACTIVATED</b>

<b>Reason:</b> ${reason}
<b>Time:</b> ${new Date().toLocaleString('en-IN')}

⚠️ All order execution is now <b>BLOCKED</b>
Use /deactivate to resume trading
    `;

    await this.sendMessage(chatId, message.trim(), 'HTML');
  }

  /**
   * Deactivate kill switch
   */
  async handleDeactivateKillSwitch(chatId) {
    killSwitch.deactivate();

    const message = `
🟢 <b>Kill Switch Deactivated</b>

Trading operations are now <b>ALLOWED</b>
<b>Time:</b> ${new Date().toLocaleString('en-IN')}

⚠️ Remember to monitor safety limits
    `;

    await this.sendMessage(chatId, message.trim(), 'HTML');
  }

  /**
   * Show status
   */
  async handleStatus(chatId) {
    const killStatus = killSwitch.getStatus();
    const brokerConnected = brokerManager.isConnected();

    const statusIcon = killStatus.isActive ? '🔴' : '🟢';
    const statusText = killStatus.isActive ? 'ACTIVE (Orders Blocked)' : 'Inactive (Orders Allowed)';

    const message = `
📊 <b>System Status</b>

<b>Kill Switch:</b> ${statusIcon} ${statusText}
${killStatus.isActive ? `<b>Reason:</b> ${killStatus.reason}\n<b>Since:</b> ${new Date(killStatus.activatedAt).toLocaleString('en-IN')}` : ''}

<b>Broker Connection:</b> ${brokerConnected ? '✅ Connected' : '❌ Not Connected'}
<b>Server Time:</b> ${new Date().toLocaleString('en-IN')}
    `;

    await this.sendMessage(chatId, message.trim(), 'HTML');
  }

  /**
   * Show safety stats
   */
  async handleSafetyStats(chatId) {
    const stats = safetyLimits.getDailyStats();
    const config = safetyLimits.getConfig();

    const pnlIcon = stats.realizedPnL >= 0 ? '📈' : '📉';
    const winRate = stats.tradesCount > 0
      ? ((stats.winsCount / stats.tradesCount) * 100).toFixed(1)
      : 0;

    const maxDailyLoss = config.totalCapital * config.maxDailyLoss;
    const remainingLoss = maxDailyLoss + stats.realizedPnL;
    const lossPercentUsed = ((Math.abs(stats.realizedPnL) / maxDailyLoss) * 100).toFixed(1);

    const message = `
🛡️ <b>Safety Limits & Stats</b>

<b>Today's P&L:</b> ${pnlIcon} ₹${stats.realizedPnL.toLocaleString('en-IN')}
<b>Trades:</b> ${stats.tradesCount} (${stats.winsCount}W / ${stats.losesCount}L)
<b>Win Rate:</b> ${winRate}%

<b>Risk Limits:</b>
• Capital: ₹${config.totalCapital.toLocaleString('en-IN')}
• Max Risk/Trade: ${(config.maxRiskPerTrade * 100).toFixed(1)}%
• Max Daily Loss: ${(config.maxDailyLoss * 100).toFixed(1)}%
• Max Positions: ${config.maxOpenPositions}

<b>Daily Loss Status:</b>
${remainingLoss > 0 ? '✅' : '⚠️'} ₹${remainingLoss.toLocaleString('en-IN')} remaining (${lossPercentUsed}% used)
    `;

    await this.sendMessage(chatId, message.trim(), 'HTML');
  }

  /**
   * Show positions
   */
  async handlePositions(chatId) {
    try {
      if (!brokerManager.isConnected()) {
        await this.sendMessage(chatId, '❌ Broker not connected');
        return;
      }

      const broker = brokerManager.getBroker();
      const result = await broker.getPositions();
      const positions = result.positions || [];

      if (positions.length === 0) {
        await this.sendMessage(chatId, '📊 No open positions');
        return;
      }

      let message = '📊 <b>Open Positions</b>\n\n';

      for (const pos of positions) {
        const pnl = pos.pnl || pos.unrealised || 0;
        const pnlIcon = pnl >= 0 ? '📈' : '📉';

        message += `<b>${pos.tradingsymbol || pos.symbol}</b>\n`;
        message += `Qty: ${pos.quantity} | ${pnlIcon} P&L: ₹${pnl.toFixed(2)}\n`;
        message += `Avg: ₹${(pos.average_price || pos.buy_price || 0).toFixed(2)}\n\n`;
      }

      await this.sendMessage(chatId, message.trim(), 'HTML');

    } catch (error) {
      await this.sendMessage(chatId, `❌ Error fetching positions: ${error.message}`);
    }
  }

  /**
   * Show P&L summary
   */
  async handlePnL(chatId) {
    const stats = safetyLimits.getDailyStats();
    const pnlIcon = stats.realizedPnL >= 0 ? '📈' : '📉';

    // Calculate average trade
    const avgTrade = stats.tradesCount > 0
      ? (stats.realizedPnL / stats.tradesCount).toFixed(2)
      : 0;

    const message = `
💰 <b>Today's P&L Summary</b>

<b>Realized P&L:</b> ${pnlIcon} ₹${stats.realizedPnL.toLocaleString('en-IN')}

<b>Trade Statistics:</b>
• Total Trades: ${stats.tradesCount}
• Wins: ${stats.winsCount} 📈
• Losses: ${stats.losesCount} 📉
• Avg/Trade: ₹${avgTrade}

<b>Last Reset:</b> ${stats.lastResetDate}
    `;

    await this.sendMessage(chatId, message.trim(), 'HTML');
  }

  /**
   * Send message to Telegram
   */
  async sendMessage(chatId, text, parseMode = 'HTML') {
    try {
      const response = await fetch(`https://api.telegram.org/bot${this.token}/sendMessage`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          chat_id: chatId,
          text: text,
          parse_mode: parseMode
        })
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error sending message:', error);
    }
  }
}

// Singleton instance
let botInstance = null;

/**
 * Initialize bot with config
 */
export function initializeTelegramBot(token, allowedChatIds = []) {
  if (botInstance) {
    botInstance.stop();
  }

  botInstance = new TelegramBot(token, allowedChatIds);
  return botInstance;
}

/**
 * Get bot instance
 */
export function getTelegramBot() {
  return botInstance;
}

export default TelegramBot;
