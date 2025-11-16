/**
 * Kill Switch Module
 * Provides emergency stop functionality for trading operations
 */

class KillSwitch {
  constructor() {
    this.isActive = false;
    this.reason = '';
    this.activatedAt = null;
    this.listeners = [];

    // Load state from localStorage
    this.loadState();
  }

  /**
   * Activate the kill switch
   * @param {string} reason - Reason for activation
   * @returns {boolean} Success status
   */
  activate(reason = 'Manual activation') {
    this.isActive = true;
    this.reason = reason;
    this.activatedAt = new Date().toISOString();

    this.saveState();
    this.notifyListeners();

    console.warn('🔴 KILL SWITCH ACTIVATED:', reason);
    return true;
  }

  /**
   * Deactivate the kill switch
   * @returns {boolean} Success status
   */
  deactivate() {
    this.isActive = false;
    this.reason = '';
    this.activatedAt = null;

    this.saveState();
    this.notifyListeners();

    console.log('🟢 Kill switch deactivated');
    return true;
  }

  /**
   * Check if kill switch is active
   * @returns {boolean} Active status
   */
  isEnabled() {
    return this.isActive;
  }

  /**
   * Get kill switch status
   * @returns {object} Status object
   */
  getStatus() {
    return {
      isActive: this.isActive,
      reason: this.reason,
      activatedAt: this.activatedAt
    };
  }

  /**
   * Check if order execution is allowed
   * @throws {Error} If kill switch is active
   */
  checkOrderAllowed() {
    if (this.isActive) {
      throw new Error(`Order execution blocked: Kill switch active (${this.reason})`);
    }
  }

  /**
   * Subscribe to kill switch state changes
   * @param {Function} callback - Callback function
   * @returns {Function} Unsubscribe function
   */
  subscribe(callback) {
    this.listeners.push(callback);

    // Return unsubscribe function
    return () => {
      this.listeners = this.listeners.filter(cb => cb !== callback);
    };
  }

  /**
   * Notify all listeners of state change
   */
  notifyListeners() {
    this.listeners.forEach(callback => {
      try {
        callback(this.getStatus());
      } catch (error) {
        console.error('Error in kill switch listener:', error);
      }
    });
  }

  /**
   * Save state to localStorage
   */
  saveState() {
    try {
      const state = {
        isActive: this.isActive,
        reason: this.reason,
        activatedAt: this.activatedAt
      };
      localStorage.setItem('killSwitchState', JSON.stringify(state));
    } catch (error) {
      console.error('Failed to save kill switch state:', error);
    }
  }

  /**
   * Load state from localStorage
   */
  loadState() {
    try {
      const saved = localStorage.getItem('killSwitchState');
      if (saved) {
        const state = JSON.parse(saved);
        this.isActive = state.isActive || false;
        this.reason = state.reason || '';
        this.activatedAt = state.activatedAt || null;

        if (this.isActive) {
          console.warn('🔴 Kill switch was active from previous session:', this.reason);
        }
      }
    } catch (error) {
      console.error('Failed to load kill switch state:', error);
    }
  }

  /**
   * Reset kill switch (clear all state)
   */
  reset() {
    this.isActive = false;
    this.reason = '';
    this.activatedAt = null;
    localStorage.removeItem('killSwitchState');
    this.notifyListeners();
  }
}

// Create singleton instance
const killSwitch = new KillSwitch();

export default killSwitch;
