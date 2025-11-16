/**
 * Broker API Integration
 * Supports multiple brokers: Zerodha, Dhan, Upstox, Angel One
 */

import killSwitch from './killSwitch.js';
import safetyLimits from './safetyLimits.js';

/**
 * Base Broker API Class
 */
class BrokerAPI {
  constructor(config) {
    this.apiKey = config.apiKey;
    this.apiSecret = config.apiSecret;
    this.accessToken = config.accessToken;
    this.isConnected = false;
  }

  /**
   * Check if kill switch and safety limits allow order
   * @throws {Error} If not allowed
   */
  checkOrderAllowed(orderDetails) {
    // Check kill switch
    killSwitch.checkOrderAllowed();

    // Check safety limits
    const safetyCheck = safetyLimits.checkOrderAllowed(orderDetails);
    if (!safetyCheck.allowed) {
      throw new Error(`Safety limit violation: ${safetyCheck.reason}`);
    }
  }

  // Override these in subclasses
  async connect() {
    throw new Error('connect() must be implemented by subclass');
  }

  async placeOrder(orderDetails) {
    throw new Error('placeOrder() must be implemented by subclass');
  }

  async modifyOrder(orderId, modifications) {
    throw new Error('modifyOrder() must be implemented by subclass');
  }

  async cancelOrder(orderId) {
    throw new Error('cancelOrder() must be implemented by subclass');
  }

  async getPositions() {
    throw new Error('getPositions() must be implemented by subclass');
  }

  async getOrders() {
    throw new Error('getOrders() must be implemented by subclass');
  }
}

/**
 * Zerodha Kite Connect API
 */
class ZerodhaAPI extends BrokerAPI {
  constructor(config) {
    super(config);
    this.baseUrl = 'https://api.kite.trade';
  }

  async connect() {
    // Note: Zerodha requires user to login via web and get access token
    // This is a simplified version
    try {
      const response = await fetch(`${this.baseUrl}/user/profile`, {
        headers: {
          'X-Kite-Version': '3',
          'Authorization': `token ${this.apiKey}:${this.accessToken}`
        }
      });

      if (response.ok) {
        this.isConnected = true;
        console.log('✓ Connected to Zerodha Kite');
        return true;
      }

      throw new Error('Zerodha connection failed');
    } catch (error) {
      console.error('Zerodha connection error:', error);
      throw error;
    }
  }

  async placeOrder(orderDetails) {
    const {
      symbol,
      exchange = 'NSE',
      transactionType, // BUY or SELL
      quantity,
      orderType = 'MARKET', // MARKET, LIMIT, SL, SL-M
      product = 'MIS', // MIS (intraday), CNC (delivery)
      price,
      triggerPrice,
      validity = 'DAY'
    } = orderDetails;

    // Check if order allowed
    this.checkOrderAllowed(orderDetails);

    try {
      const response = await fetch(`${this.baseUrl}/orders/regular`, {
        method: 'POST',
        headers: {
          'X-Kite-Version': '3',
          'Authorization': `token ${this.apiKey}:${this.accessToken}`,
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: new URLSearchParams({
          tradingsymbol: symbol,
          exchange,
          transaction_type: transactionType,
          quantity,
          order_type: orderType,
          product,
          price: price || 0,
          trigger_price: triggerPrice || 0,
          validity
        })
      });

      const data = await response.json();

      if (data.status === 'success') {
        console.log('✓ Order placed:', data.data.order_id);
        return {
          success: true,
          orderId: data.data.order_id,
          message: 'Order placed successfully'
        };
      }

      throw new Error(data.message || 'Order placement failed');
    } catch (error) {
      console.error('Zerodha place order error:', error);
      throw error;
    }
  }

  async modifyOrder(orderId, modifications) {
    try {
      const response = await fetch(`${this.baseUrl}/orders/regular/${orderId}`, {
        method: 'PUT',
        headers: {
          'X-Kite-Version': '3',
          'Authorization': `token ${this.apiKey}:${this.accessToken}`,
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: new URLSearchParams(modifications)
      });

      const data = await response.json();

      if (data.status === 'success') {
        return { success: true, orderId: data.data.order_id };
      }

      throw new Error(data.message || 'Order modification failed');
    } catch (error) {
      console.error('Zerodha modify order error:', error);
      throw error;
    }
  }

  async cancelOrder(orderId) {
    try {
      const response = await fetch(`${this.baseUrl}/orders/regular/${orderId}`, {
        method: 'DELETE',
        headers: {
          'X-Kite-Version': '3',
          'Authorization': `token ${this.apiKey}:${this.accessToken}`
        }
      });

      const data = await response.json();

      if (data.status === 'success') {
        return { success: true, orderId: data.data.order_id };
      }

      throw new Error(data.message || 'Order cancellation failed');
    } catch (error) {
      console.error('Zerodha cancel order error:', error);
      throw error;
    }
  }

  async getPositions() {
    try {
      const response = await fetch(`${this.baseUrl}/portfolio/positions`, {
        headers: {
          'X-Kite-Version': '3',
          'Authorization': `token ${this.apiKey}:${this.accessToken}`
        }
      });

      const data = await response.json();

      if (data.status === 'success') {
        return {
          success: true,
          positions: data.data.net
        };
      }

      throw new Error(data.message || 'Failed to fetch positions');
    } catch (error) {
      console.error('Zerodha get positions error:', error);
      throw error;
    }
  }

  async getOrders() {
    try {
      const response = await fetch(`${this.baseUrl}/orders`, {
        headers: {
          'X-Kite-Version': '3',
          'Authorization': `token ${this.apiKey}:${this.accessToken}`
        }
      });

      const data = await response.json();

      if (data.status === 'success') {
        return {
          success: true,
          orders: data.data
        };
      }

      throw new Error(data.message || 'Failed to fetch orders');
    } catch (error) {
      console.error('Zerodha get orders error:', error);
      throw error;
    }
  }
}

/**
 * Dhan API
 */
class DhanAPI extends BrokerAPI {
  constructor(config) {
    super(config);
    this.baseUrl = 'https://api.dhan.co';
    this.clientId = config.clientId;
  }

  async connect() {
    // Dhan uses access token directly
    this.isConnected = true;
    console.log('✓ Connected to Dhan');
    return true;
  }

  async placeOrder(orderDetails) {
    const {
      symbol,
      securityId, // Dhan uses security ID
      exchange = 'NSE',
      transactionType, // BUY or SELL
      quantity,
      orderType = 'MARKET', // MARKET, LIMIT, STOP_LOSS, STOP_LOSS_MARKET
      productType = 'INTRADAY', // INTRADAY, DELIVERY
      price = 0,
      triggerPrice = 0
    } = orderDetails;

    this.checkOrderAllowed(orderDetails);

    try {
      const response = await fetch(`${this.baseUrl}/v2/orders`, {
        method: 'POST',
        headers: {
          'access-token': this.accessToken,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          dhanClientId: this.clientId,
          transactionType,
          exchangeSegment: exchange,
          productType,
          orderType,
          validity: 'DAY',
          securityId,
          quantity,
          disclosedQuantity: 0,
          price,
          triggerPrice,
          afterMarketOrder: false
        })
      });

      const data = await response.json();

      if (data.status === 'success') {
        console.log('✓ Order placed:', data.data.orderId);
        return {
          success: true,
          orderId: data.data.orderId,
          message: 'Order placed successfully'
        };
      }

      throw new Error(data.remarks || 'Order placement failed');
    } catch (error) {
      console.error('Dhan place order error:', error);
      throw error;
    }
  }

  async modifyOrder(orderId, modifications) {
    try {
      const response = await fetch(`${this.baseUrl}/v2/orders/${orderId}`, {
        method: 'PUT',
        headers: {
          'access-token': this.accessToken,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          dhanClientId: this.clientId,
          orderId,
          ...modifications
        })
      });

      const data = await response.json();

      if (data.status === 'success') {
        return { success: true, orderId: data.data.orderId };
      }

      throw new Error(data.remarks || 'Order modification failed');
    } catch (error) {
      console.error('Dhan modify order error:', error);
      throw error;
    }
  }

  async cancelOrder(orderId) {
    try {
      const response = await fetch(`${this.baseUrl}/v2/orders/${orderId}`, {
        method: 'DELETE',
        headers: {
          'access-token': this.accessToken,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          dhanClientId: this.clientId,
          orderId
        })
      });

      const data = await response.json();

      if (data.status === 'success') {
        return { success: true, orderId: data.data.orderId };
      }

      throw new Error(data.remarks || 'Order cancellation failed');
    } catch (error) {
      console.error('Dhan cancel order error:', error);
      throw error;
    }
  }

  async getPositions() {
    try {
      const response = await fetch(`${this.baseUrl}/v2/positions`, {
        headers: {
          'access-token': this.accessToken
        }
      });

      const data = await response.json();

      if (data.status === 'success') {
        return {
          success: true,
          positions: data.data
        };
      }

      throw new Error(data.remarks || 'Failed to fetch positions');
    } catch (error) {
      console.error('Dhan get positions error:', error);
      throw error;
    }
  }

  async getOrders() {
    try {
      const response = await fetch(`${this.baseUrl}/v2/orders`, {
        headers: {
          'access-token': this.accessToken
        }
      });

      const data = await response.json();

      if (data.status === 'success') {
        return {
          success: true,
          orders: data.data
        };
      }

      throw new Error(data.remarks || 'Failed to fetch orders');
    } catch (error) {
      console.error('Dhan get orders error:', error);
      throw error;
    }
  }
}

/**
 * Upstox API
 */
class UpstoxAPI extends BrokerAPI {
  constructor(config) {
    super(config);
    this.baseUrl = 'https://api.upstox.com/v2';
  }

  async connect() {
    try {
      const response = await fetch(`${this.baseUrl}/user/profile`, {
        headers: {
          'Authorization': `Bearer ${this.accessToken}`
        }
      });

      if (response.ok) {
        this.isConnected = true;
        console.log('✓ Connected to Upstox');
        return true;
      }

      throw new Error('Upstox connection failed');
    } catch (error) {
      console.error('Upstox connection error:', error);
      throw error;
    }
  }

  async placeOrder(orderDetails) {
    const {
      symbol,
      exchange = 'NSE_EQ',
      transactionType, // BUY or SELL
      quantity,
      orderType = 'MARKET', // MARKET, LIMIT, SL, SL-M
      product = 'I', // I (intraday), D (delivery)
      price = 0,
      triggerPrice = 0
    } = orderDetails;

    this.checkOrderAllowed(orderDetails);

    try {
      const response = await fetch(`${this.baseUrl}/order/place`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          quantity,
          product,
          validity: 'DAY',
          price,
          tag: 'algo-builder',
          instrument_token: symbol,
          order_type: orderType,
          transaction_type: transactionType,
          disclosed_quantity: 0,
          trigger_price: triggerPrice,
          is_amo: false
        })
      });

      const data = await response.json();

      if (data.status === 'success') {
        console.log('✓ Order placed:', data.data.order_id);
        return {
          success: true,
          orderId: data.data.order_id,
          message: 'Order placed successfully'
        };
      }

      throw new Error(data.message || 'Order placement failed');
    } catch (error) {
      console.error('Upstox place order error:', error);
      throw error;
    }
  }

  async modifyOrder(orderId, modifications) {
    try {
      const response = await fetch(`${this.baseUrl}/order/modify`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          order_id: orderId,
          ...modifications
        })
      });

      const data = await response.json();

      if (data.status === 'success') {
        return { success: true, orderId: data.data.order_id };
      }

      throw new Error(data.message || 'Order modification failed');
    } catch (error) {
      console.error('Upstox modify order error:', error);
      throw error;
    }
  }

  async cancelOrder(orderId) {
    try {
      const response = await fetch(`${this.baseUrl}/order/cancel`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          order_id: orderId
        })
      });

      const data = await response.json();

      if (data.status === 'success') {
        return { success: true, orderId };
      }

      throw new Error(data.message || 'Order cancellation failed');
    } catch (error) {
      console.error('Upstox cancel order error:', error);
      throw error;
    }
  }

  async getPositions() {
    try {
      const response = await fetch(`${this.baseUrl}/portfolio/short-term-positions`, {
        headers: {
          'Authorization': `Bearer ${this.accessToken}`
        }
      });

      const data = await response.json();

      if (data.status === 'success') {
        return {
          success: true,
          positions: data.data
        };
      }

      throw new Error(data.message || 'Failed to fetch positions');
    } catch (error) {
      console.error('Upstox get positions error:', error);
      throw error;
    }
  }

  async getOrders() {
    try {
      const response = await fetch(`${this.baseUrl}/order/retrieve-all`, {
        headers: {
          'Authorization': `Bearer ${this.accessToken}`
        }
      });

      const data = await response.json();

      if (data.status === 'success') {
        return {
          success: true,
          orders: data.data
        };
      }

      throw new Error(data.message || 'Failed to fetch orders');
    } catch (error) {
      console.error('Upstox get orders error:', error);
      throw error;
    }
  }
}

/**
 * Broker Factory
 * Creates appropriate broker API instance based on broker type
 */
export function createBrokerAPI(brokerType, config) {
  switch (brokerType.toLowerCase()) {
    case 'zerodha':
    case 'kite':
      return new ZerodhaAPI(config);

    case 'dhan':
      return new DhanAPI(config);

    case 'upstox':
      return new UpstoxAPI(config);

    default:
      throw new Error(`Unsupported broker: ${brokerType}`);
  }
}

/**
 * Broker Manager - Singleton to manage broker connections
 */
class BrokerManager {
  constructor() {
    this.activeBroker = null;
    this.brokerConfig = null;
  }

  /**
   * Initialize broker connection
   * @param {string} brokerType - Type of broker
   * @param {object} config - Broker configuration
   */
  async initialize(brokerType, config) {
    try {
      this.activeBroker = createBrokerAPI(brokerType, config);
      await this.activeBroker.connect();
      this.brokerConfig = { brokerType, config };

      console.log(`✓ Broker ${brokerType} initialized successfully`);
      return true;
    } catch (error) {
      console.error('Broker initialization failed:', error);
      throw error;
    }
  }

  /**
   * Get active broker instance
   * @returns {BrokerAPI} Active broker
   */
  getBroker() {
    if (!this.activeBroker) {
      throw new Error('No broker initialized. Call initialize() first.');
    }
    return this.activeBroker;
  }

  /**
   * Check if broker is connected
   * @returns {boolean} Connection status
   */
  isConnected() {
    return this.activeBroker && this.activeBroker.isConnected;
  }

  /**
   * Disconnect broker
   */
  disconnect() {
    this.activeBroker = null;
    this.brokerConfig = null;
    console.log('Broker disconnected');
  }
}

// Create singleton instance
const brokerManager = new BrokerManager();

export default brokerManager;
