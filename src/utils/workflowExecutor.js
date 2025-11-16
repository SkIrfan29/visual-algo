import brokerManager from './brokerAPI.js';
import killSwitch from './killSwitch.js';

export async function executeNode(node, workflow) {
  switch (node.type) {
    case "marketData":
      return await executeMarketDataNode(node);

    // Broker order nodes
    case "dhanCreateOrder":
    case "zerodhaCreateOrder":
    case "upstoxCreateOrder":
      return await executeCreateOrderNode(node);

    case "dhanDeleteOrder":
    case "zerodhaDeleteOrder":
    case "upstoxDeleteOrder":
      return await executeCancelOrderNode(node);

    case "dhanUpdateOrder":
    case "zerodhaUpdateOrder":
    case "upstoxUpdateOrder":
      return await executeModifyOrderNode(node);

    case "dhanGetPositions":
    case "zerodhaGetPositions":
    case "upstoxGetPositions":
      return await executeGetPositionsNode(node);

    case "dhanClosePositions":
    case "zerodhaClosePositions":
    case "upstoxClosePositions":
      return await executeClosePositionsNode(node);

    // Telegram nodes
    case "telegramSendMessage":
      return await executeTelegramMessageNode(node);

    case "telegramSendPhoto":
      return await executeTelegramPhotoNode(node);

    // Add other node types here as we implement them
    default:
      throw new Error(`Unsupported node type: ${node.type}`);
  }
}

async function executeMarketDataNode(node) {
  try {
    const { url, method = "GET", headers = {} } = node.config;
    if (!url) {
      throw new Error("No URL configured for market data node");
    }

    const response = await fetch(url, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...headers,
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();

    // Store the result in the node's output
    node.output = { data };

    return data;
  } catch (error) {
    console.error("Error executing market data node:", error);
    throw new Error(`Market data fetch failed: ${error.message}`);
  }
}

/**
 * Execute order creation node
 */
async function executeCreateOrderNode(node) {
  try {
    // Check kill switch first
    killSwitch.checkOrderAllowed();

    const {
      symbol,
      orderType = 'MARKET',
      transactionType,
      quantity,
      price,
      triggerPrice,
      product,
      stopLoss
    } = node.config;

    if (!symbol || !transactionType || !quantity) {
      throw new Error('Missing required order parameters: symbol, transactionType, or quantity');
    }

    // Get broker instance
    const broker = brokerManager.getBroker();

    // Place order
    const result = await broker.placeOrder({
      symbol,
      orderType,
      transactionType,
      quantity: parseInt(quantity),
      price: parseFloat(price) || 0,
      triggerPrice: parseFloat(triggerPrice) || 0,
      product: product || 'MIS',
      stopLoss: parseFloat(stopLoss) || 0
    });

    // Store result in node output
    node.output = {
      orderId: result.orderId,
      status: 'success',
      message: result.message,
      timestamp: new Date().toISOString()
    };

    console.log('✓ Order placed successfully:', result.orderId);
    return result;

  } catch (error) {
    console.error('Error placing order:', error);
    node.output = {
      status: 'error',
      error: error.message,
      timestamp: new Date().toISOString()
    };
    throw error;
  }
}

/**
 * Execute order cancellation node
 */
async function executeCancelOrderNode(node) {
  try {
    const { orderId } = node.config;

    if (!orderId) {
      throw new Error('Missing required parameter: orderId');
    }

    const broker = brokerManager.getBroker();
    const result = await broker.cancelOrder(orderId);

    node.output = {
      orderId: result.orderId,
      status: 'cancelled',
      timestamp: new Date().toISOString()
    };

    console.log('✓ Order cancelled:', orderId);
    return result;

  } catch (error) {
    console.error('Error cancelling order:', error);
    node.output = {
      status: 'error',
      error: error.message,
      timestamp: new Date().toISOString()
    };
    throw error;
  }
}

/**
 * Execute order modification node
 */
async function executeModifyOrderNode(node) {
  try {
    const { orderId, quantity, price, triggerPrice } = node.config;

    if (!orderId) {
      throw new Error('Missing required parameter: orderId');
    }

    const modifications = {};
    if (quantity) modifications.quantity = parseInt(quantity);
    if (price) modifications.price = parseFloat(price);
    if (triggerPrice) modifications.trigger_price = parseFloat(triggerPrice);

    const broker = brokerManager.getBroker();
    const result = await broker.modifyOrder(orderId, modifications);

    node.output = {
      orderId: result.orderId,
      status: 'modified',
      modifications,
      timestamp: new Date().toISOString()
    };

    console.log('✓ Order modified:', orderId);
    return result;

  } catch (error) {
    console.error('Error modifying order:', error);
    node.output = {
      status: 'error',
      error: error.message,
      timestamp: new Date().toISOString()
    };
    throw error;
  }
}

/**
 * Execute get positions node
 */
async function executeGetPositionsNode(node) {
  try {
    const broker = brokerManager.getBroker();
    const result = await broker.getPositions();

    node.output = {
      positions: result.positions,
      count: result.positions.length,
      timestamp: new Date().toISOString()
    };

    console.log(`✓ Fetched ${result.positions.length} positions`);
    return result;

  } catch (error) {
    console.error('Error fetching positions:', error);
    node.output = {
      status: 'error',
      error: error.message,
      timestamp: new Date().toISOString()
    };
    throw error;
  }
}

/**
 * Execute close positions node
 */
async function executeClosePositionsNode(node) {
  try {
    const { productType = 'ALL' } = node.config;

    const broker = brokerManager.getBroker();
    const positionsResult = await broker.getPositions();
    const positions = positionsResult.positions;

    const closedOrders = [];

    for (const position of positions) {
      // Filter by product type if specified
      if (productType !== 'ALL' && position.product !== productType) {
        continue;
      }

      // Only close positions with non-zero quantity
      if (position.quantity === 0) {
        continue;
      }

      try {
        // Create reverse order to close position
        const closeOrder = await broker.placeOrder({
          symbol: position.tradingsymbol || position.symbol,
          transactionType: position.quantity > 0 ? 'SELL' : 'BUY',
          quantity: Math.abs(position.quantity),
          orderType: 'MARKET',
          product: position.product
        });

        closedOrders.push({
          symbol: position.tradingsymbol || position.symbol,
          orderId: closeOrder.orderId,
          quantity: Math.abs(position.quantity)
        });

        console.log(`✓ Closed position: ${position.tradingsymbol || position.symbol}`);

      } catch (error) {
        console.error(`Failed to close position ${position.tradingsymbol || position.symbol}:`, error);
      }
    }

    node.output = {
      closedCount: closedOrders.length,
      closedOrders,
      timestamp: new Date().toISOString()
    };

    return { success: true, closedOrders };

  } catch (error) {
    console.error('Error closing positions:', error);
    node.output = {
      status: 'error',
      error: error.message,
      timestamp: new Date().toISOString()
    };
    throw error;
  }
}

/**
 * Execute Telegram message node
 */
async function executeTelegramMessageNode(node) {
  try {
    const { chatId, message, parseMode = 'HTML', disableNotification = false } = node.config;
    const telegramToken = process.env.TELEGRAM_BOT_TOKEN || localStorage.getItem('telegramBotToken');

    if (!telegramToken) {
      throw new Error('Telegram bot token not configured');
    }

    if (!chatId || !message) {
      throw new Error('Missing required parameters: chatId or message');
    }

    const response = await fetch(`https://api.telegram.org/bot${telegramToken}/sendMessage`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
        parse_mode: parseMode === 'None' ? undefined : parseMode,
        disable_notification: disableNotification
      })
    });

    if (!response.ok) {
      throw new Error(`Telegram API error: ${response.status}`);
    }

    const data = await response.json();

    node.output = {
      messageId: data.result.message_id,
      status: 'sent',
      timestamp: new Date().toISOString()
    };

    console.log('✓ Telegram message sent:', data.result.message_id);
    return data.result;

  } catch (error) {
    console.error('Error sending Telegram message:', error);
    node.output = {
      status: 'error',
      error: error.message,
      timestamp: new Date().toISOString()
    };
    throw error;
  }
}

/**
 * Execute Telegram photo node
 */
async function executeTelegramPhotoNode(node) {
  try {
    const { chatId, photoUrl, caption = '', parseMode = 'HTML', disableNotification = false } = node.config;
    const telegramToken = process.env.TELEGRAM_BOT_TOKEN || localStorage.getItem('telegramBotToken');

    if (!telegramToken) {
      throw new Error('Telegram bot token not configured');
    }

    if (!chatId || !photoUrl) {
      throw new Error('Missing required parameters: chatId or photoUrl');
    }

    const response = await fetch(`https://api.telegram.org/bot${telegramToken}/sendPhoto`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        chat_id: chatId,
        photo: photoUrl,
        caption: caption,
        parse_mode: parseMode === 'None' ? undefined : parseMode,
        disable_notification: disableNotification
      })
    });

    if (!response.ok) {
      throw new Error(`Telegram API error: ${response.status}`);
    }

    const data = await response.json();

    node.output = {
      messageId: data.result.message_id,
      status: 'sent',
      timestamp: new Date().toISOString()
    };

    console.log('✓ Telegram photo sent:', data.result.message_id);
    return data.result;

  } catch (error) {
    console.error('Error sending Telegram photo:', error);
    node.output = {
      status: 'error',
      error: error.message,
      timestamp: new Date().toISOString()
    };
    throw error;
  }
}
