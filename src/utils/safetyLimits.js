/**
 * Safety Limits Module
 * Enforces risk management rules for trading operations
 */

class SafetyLimits {
  constructor() {
    this.config = {
      maxRiskPerTrade: 0.01, // 1% of capital per trade
      maxDailyLoss: 0.02, // 2% of capital daily loss limit
      maxPositionSize: 0.1, // 10% of capital in single position
      maxOpenPositions: 5, // Maximum number of concurrent positions
      totalCapital: 100000, // Total capital (will be overridden by user config)
    };

    this.dailyStats = {
      realizedPnL: 0,
      tradesCount: 0,
      losesCount: 0,
      winsCount: 0,
      lastResetDate: new Date().toDateString()
    };

    this.loadConfig();
    this.loadDailyStats();
  }

  /**
   * Update safety configuration
   * @param {object} newConfig - New configuration
   */
  updateConfig(newConfig) {
    this.config = { ...this.config, ...newConfig };
    this.saveConfig();
  }

  /**
   * Get current configuration
   * @returns {object} Current config
   */
  getConfig() {
    return { ...this.config };
  }

  /**
   * Check if order is allowed based on risk limits
   * @param {object} orderDetails - Order details (quantity, price, etc.)
   * @returns {object} { allowed: boolean, reason: string }
   */
  checkOrderAllowed(orderDetails) {
    const { quantity, price, stopLoss } = orderDetails;

    // Reset daily stats if new day
    this.checkAndResetDailyStats();

    // Check daily loss limit
    if (this.dailyStats.realizedPnL <= -this.config.maxDailyLoss * this.config.totalCapital) {
      return {
        allowed: false,
        reason: `Daily loss limit reached (${(this.config.maxDailyLoss * 100).toFixed(1)}%)`
      };
    }

    // Calculate order value
    const orderValue = quantity * price;

    // Check position size limit
    const maxPositionValue = this.config.maxPositionSize * this.config.totalCapital;
    if (orderValue > maxPositionValue) {
      return {
        allowed: false,
        reason: `Position size exceeds ${(this.config.maxPositionSize * 100).toFixed(1)}% of capital`
      };
    }

    // Check risk per trade (if stop loss provided)
    if (stopLoss) {
      const riskAmount = Math.abs((price - stopLoss) * quantity);
      const maxRisk = this.config.maxRiskPerTrade * this.config.totalCapital;

      if (riskAmount > maxRisk) {
        return {
          allowed: false,
          reason: `Risk per trade exceeds ${(this.config.maxRiskPerTrade * 100).toFixed(1)}% of capital`
        };
      }
    }

    // All checks passed
    return { allowed: true, reason: '' };
  }

  /**
   * Check if max open positions limit reached
   * @param {number} currentPositions - Current number of open positions
   * @returns {object} { allowed: boolean, reason: string }
   */
  checkMaxPositions(currentPositions) {
    if (currentPositions >= this.config.maxOpenPositions) {
      return {
        allowed: false,
        reason: `Maximum ${this.config.maxOpenPositions} open positions limit reached`
      };
    }

    return { allowed: true, reason: '' };
  }

  /**
   * Record trade result
   * @param {object} tradeResult - Trade result details
   */
  recordTrade(tradeResult) {
    const { pnl, isWin } = tradeResult;

    this.dailyStats.tradesCount++;
    this.dailyStats.realizedPnL += pnl;

    if (isWin) {
      this.dailyStats.winsCount++;
    } else {
      this.dailyStats.losesCount++;
    }

    this.saveDailyStats();
  }

  /**
   * Get daily statistics
   * @returns {object} Daily stats
   */
  getDailyStats() {
    this.checkAndResetDailyStats();
    return { ...this.dailyStats };
  }

  /**
   * Check and reset daily stats if new day
   */
  checkAndResetDailyStats() {
    const today = new Date().toDateString();

    if (this.dailyStats.lastResetDate !== today) {
      this.dailyStats = {
        realizedPnL: 0,
        tradesCount: 0,
        losesCount: 0,
        winsCount: 0,
        lastResetDate: today
      };
      this.saveDailyStats();
      console.log('Daily stats reset for new trading day');
    }
  }

  /**
   * Calculate position size based on risk
   * @param {object} params - { entryPrice, stopLoss, riskPercent }
   * @returns {number} Recommended quantity
   */
  calculatePositionSize(params) {
    const { entryPrice, stopLoss, riskPercent = this.config.maxRiskPerTrade } = params;

    const riskAmount = riskPercent * this.config.totalCapital;
    const riskPerShare = Math.abs(entryPrice - stopLoss);

    if (riskPerShare === 0) {
      return 0;
    }

    const quantity = Math.floor(riskAmount / riskPerShare);
    return quantity;
  }

  /**
   * Save configuration to localStorage
   */
  saveConfig() {
    try {
      localStorage.setItem('safetyLimitsConfig', JSON.stringify(this.config));
    } catch (error) {
      console.error('Failed to save safety limits config:', error);
    }
  }

  /**
   * Load configuration from localStorage
   */
  loadConfig() {
    try {
      const saved = localStorage.getItem('safetyLimitsConfig');
      if (saved) {
        this.config = { ...this.config, ...JSON.parse(saved) };
      }
    } catch (error) {
      console.error('Failed to load safety limits config:', error);
    }
  }

  /**
   * Save daily stats to localStorage
   */
  saveDailyStats() {
    try {
      localStorage.setItem('dailyTradingStats', JSON.stringify(this.dailyStats));
    } catch (error) {
      console.error('Failed to save daily stats:', error);
    }
  }

  /**
   * Load daily stats from localStorage
   */
  loadDailyStats() {
    try {
      const saved = localStorage.getItem('dailyTradingStats');
      if (saved) {
        this.dailyStats = JSON.parse(saved);
        this.checkAndResetDailyStats(); // Reset if needed
      }
    } catch (error) {
      console.error('Failed to load daily stats:', error);
    }
  }

  /**
   * Reset all stats and configuration
   */
  reset() {
    this.config = {
      maxRiskPerTrade: 0.01,
      maxDailyLoss: 0.02,
      maxPositionSize: 0.1,
      maxOpenPositions: 5,
      totalCapital: 100000
    };

    this.dailyStats = {
      realizedPnL: 0,
      tradesCount: 0,
      losesCount: 0,
      winsCount: 0,
      lastResetDate: new Date().toDateString()
    };

    localStorage.removeItem('safetyLimitsConfig');
    localStorage.removeItem('dailyTradingStats');
  }
}

// Create singleton instance
const safetyLimits = new SafetyLimits();

export default safetyLimits;
