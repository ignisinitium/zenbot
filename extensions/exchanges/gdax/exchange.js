var crypto = require('crypto'),
  https = require('https'),
  WebSocket = require('ws'),
  minimist = require('minimist')

module.exports = function gdax (conf) {
  var so = minimist(process.argv)
  var websocket_client = {}, websocket_cache = {}

  // API Configuration
  var apiConfig = {
    // Production endpoints
    restURI: 'https://api.exchange.coinbase.com',
    websocketURI: 'wss://ws-feed.exchange.coinbase.com',
    // Sandbox endpoints (used when conf.gdax.sandbox is true)
    sandboxRestURI: 'https://api-public.sandbox.exchange.coinbase.com',
    sandboxWebsocketURI: 'wss://ws-feed-public.sandbox.exchange.coinbase.com'
  }

  function getRestURI() {
    return conf.gdax.sandbox === true ? apiConfig.sandboxRestURI : apiConfig.restURI
  }

  function getWebsocketURI() {
    return conf.gdax.sandbox === true ? apiConfig.sandboxWebsocketURI : apiConfig.websocketURI
  }

  // Generate authentication signature for REST API
  function generateSignature(timestamp, method, requestPath, body) {
    var what = timestamp + method.toUpperCase() + requestPath + (body || '')
    var key = Buffer.from(conf.gdax.b64secret, 'base64')
    var hmac = crypto.createHmac('sha256', key)
    return hmac.update(what).digest('base64')
  }

  // Make authenticated REST API request
  function makeRequest(method, path, body, cb) {
    var timestamp = Date.now() / 1000
    var bodyStr = body ? JSON.stringify(body) : ''
    var signature = generateSignature(timestamp.toString(), method, path, bodyStr)

    var url = new URL(getRestURI() + path)
    var options = {
      hostname: url.hostname,
      port: 443,
      path: url.pathname + url.search,
      method: method,
      headers: {
        'CB-ACCESS-KEY': conf.gdax.key,
        'CB-ACCESS-SIGN': signature,
        'CB-ACCESS-TIMESTAMP': timestamp,
        'CB-ACCESS-PASSPHRASE': conf.gdax.passphrase,
        'Content-Type': 'application/json',
        'User-Agent': 'zenbot'
      }
    }

    var req = https.request(options, function(res) {
      var data = ''
      res.on('data', function(chunk) {
        data += chunk
      })
      res.on('end', function() {
        var parsed
        try {
          parsed = JSON.parse(data)
        } catch (e) {
          return cb(new Error('Invalid JSON response: ' + data))
        }
        if (res.statusCode !== 200) {
          var err = new Error('HTTP ' + res.statusCode + ': ' + (parsed.message || data))
          err.code = 'HTTP_STATUS'
          err.statusCode = res.statusCode
          err.body = parsed
          return cb(err, res, parsed)
        }
        cb(null, res, parsed)
      })
    })

    req.on('error', function(err) {
      cb(err)
    })

    if (bodyStr) {
      req.write(bodyStr)
    }
    req.end()
  }

  // Make public (unauthenticated) REST API request
  function makePublicRequest(method, path, cb) {
    var url = new URL(getRestURI() + path)
    var options = {
      hostname: url.hostname,
      port: 443,
      path: url.pathname + url.search,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'zenbot'
      }
    }

    var req = https.request(options, function(res) {
      var data = ''
      res.on('data', function(chunk) {
        data += chunk
      })
      res.on('end', function() {
        var parsed
        try {
          parsed = JSON.parse(data)
        } catch (e) {
          return cb(new Error('Invalid JSON response: ' + data))
        }
        if (res.statusCode !== 200) {
          var err = new Error('HTTP ' + res.statusCode + ': ' + (parsed.message || data))
          err.code = 'HTTP_STATUS'
          err.statusCode = res.statusCode
          err.body = parsed
          return cb(err, res, parsed)
        }
        cb(null, res, parsed)
      })
    })

    req.on('error', function(err) {
      cb(err)
    })

    req.end()
  }

  function websocketClient(product_id) {
    if (!websocket_client[product_id]) {
      var client_state = {}

      // Initialize websocket cache
      websocket_cache[product_id] = {
        trades: [],
        trade_ids: [],
        orders: {},
        ticker: {}
      }

      var wsURI = getWebsocketURI()
      websocket_client[product_id] = new WebSocket(wsURI)

      websocket_client[product_id].on('open', function() {
        if (so.debug) {
          console.log('websocket connection to ' + product_id + ' opened')
        }

        // Build subscription message
        var subscribeMsg = {
          type: 'subscribe',
          product_ids: [product_id],
          channels: ['matches', 'ticker', 'heartbeat']
        }

        // Add authentication for user channel if credentials available
        if (conf.gdax.key && conf.gdax.key !== 'YOUR-API-KEY') {
          var timestamp = Date.now() / 1000
          var signature = generateSignature(timestamp.toString(), 'GET', '/users/self/verify', '')

          subscribeMsg.signature = signature
          subscribeMsg.key = conf.gdax.key
          subscribeMsg.passphrase = conf.gdax.passphrase
          subscribeMsg.timestamp = timestamp.toString()
          subscribeMsg.channels.push('user')
        }

        websocket_client[product_id].send(JSON.stringify(subscribeMsg))
      })

      websocket_client[product_id].on('message', function(data) {
        var message
        try {
          message = JSON.parse(data)
        } catch (e) {
          if (so.debug) {
            console.error('websocket parse error:', e)
          }
          return
        }

        // Handle user-specific messages (orders)
        if (message.user_id) {
          if (so.debug) {
            console.log('websocket user channel income', message)
          }

          switch (message.type) {
          case 'open':
            handleOrderOpen(message, product_id)
            break
          case 'done':
            handleOrderDone(message, product_id)
            break
          case 'change':
            handleOrderChange(message, product_id)
            break
          case 'match':
            handleOrderMatch(message, product_id)
            break
          }
        }

        // Handle public messages
        switch (message.type) {
        case 'match':
          handleTrade(message, product_id)
          break
        case 'ticker':
          handleTicker(message, product_id)
          break
        case 'subscriptions':
          if (so.debug) {
            console.log('websocket subscribed:', message.channels)
          }
          break
        case 'error':
          console.error('websocket error message:', message.message)
          break
        }
      })

      websocket_client[product_id].on('error', function(err) {
        client_state.errored = true
        if (so.debug) {
          console.error('websocket error:', err, 'restarting websocket connection')
        }
        websocket_client[product_id].close()
        websocket_client[product_id] = null
        websocket_cache[product_id] = null
        setTimeout(function() {
          websocketClient(product_id)
        }, 5000)
      })

      websocket_client[product_id].on('close', function() {
        if (client_state.errored) {
          client_state.errored = false
          return
        }
        if (so.debug) {
          console.error('websocket connection to ' + product_id + ' closed, attempting reconnect')
        }
        websocket_client[product_id] = null
        setTimeout(function() {
          websocketClient(product_id)
        }, 5000)
      })
    }
    return websocket_client[product_id]
  }

  function handleOrderOpen(update, product_id) {
    websocket_cache[product_id].orders['~' + update.order_id] = {
      id: update.order_id,
      price: update.price,
      size: update.remaining_size,
      product_id: update.product_id,
      side: update.side,
      status: 'open',
      settled: false,
      filled_size: 0
    }
  }

  function handleOrderDone(update, product_id) {
    var cached_order = websocket_cache[product_id].orders['~' + update.order_id]
    if (cached_order) {
      var reason = update.reason
      cached_order.status = 'done'

      if (reason && reason === 'canceled') {
        cached_order.status = 'rejected'
        cached_order.reject_reason = 'post only'
      }

      cached_order.done_at = update.time
      cached_order.done_reason = reason
      cached_order.settled = true
    }
  }

  function handleOrderChange(update, product_id) {
    var cached_order = websocket_cache[product_id].orders['~' + update.order_id]
    if (cached_order && update.new_size) {
      cached_order.size = update.new_size
    }
  }

  function handleOrderMatch(update, product_id) {
    var cached_order = websocket_cache[product_id].orders['~' + update.maker_order_id] ||
                       websocket_cache[product_id].orders['~' + update.taker_order_id]
    if (cached_order) {
      cached_order.price = update.price
      cached_order.filled_size = (parseFloat(cached_order.filled_size) + parseFloat(update.size)).toString()
    }
  }

  function handleTrade(trade, product_id) {
    var cache = websocket_cache[product_id]
    cache.trades.push(trade)
    cache.trade_ids.push(trade.trade_id)
  }

  function handleTicker(ticker, product_id) {
    websocket_cache[product_id].ticker = ticker
  }

  function retry(method, args, err) {
    if (method !== 'getTrades') {
      console.error(('\nCoinbase API is down! unable to call ' + method + ', retrying in 10s').red)
      if (err) console.error(err)
      console.error(args.slice(0, -1))
    }
    setTimeout(function() {
      exchange[method].apply(exchange, args)
    }, 10000)
  }

  function validateCredentials() {
    if (!conf.gdax || !conf.gdax.key || conf.gdax.key === 'YOUR-API-KEY') {
      throw new Error('please configure your Coinbase credentials in conf.js')
    }
  }

  var orders = {}

  var exchange = {
    name: 'gdax',
    historyScan: 'backward',
    makerFee: 0.40,
    takerFee: 0.60,
    backfillRateLimit: 335,

    getProducts: function() {
      return require('./products.json')
    },

    getTrades: function(opts, cb) {
      var func_args = [].slice.call(arguments)

      // Initialize websocket for this product
      websocketClient(opts.product_id)

      var path = '/products/' + opts.product_id + '/trades'
      var queryParams = []

      if (opts.from) {
        queryParams.push('before=' + opts.from)
      } else if (opts.to) {
        queryParams.push('after=' + opts.to)
      }

      if (queryParams.length > 0) {
        path += '?' + queryParams.join('&')
      }

      // Check websocket cache first
      var cache = websocket_cache[opts.product_id]
      if (cache) {
        var max_trade_id = cache.trade_ids.reduce(function(a, b) {
          return Math.max(a, b)
        }, -1)

        if (opts.from && max_trade_id >= opts.from) {
          var fromIndex = cache.trades.findIndex(function(value) {
            return value.trade_id === opts.from
          })
          var newTrades = cache.trades.slice(fromIndex + 1)
          newTrades = newTrades.map(function(trade) {
            return {
              trade_id: trade.trade_id,
              time: new Date(trade.time).getTime(),
              size: Number(trade.size),
              price: Number(trade.price),
              side: trade.side
            }
          })
          newTrades.reverse()
          cb(null, newTrades)
          cache.trades = cache.trades.slice(fromIndex)
          cache.trade_ids = cache.trade_ids.slice(fromIndex)
          return
        }
      }

      if (so.debug) console.log('getTrades call:', path)

      makePublicRequest('GET', path, function(err, resp, body) {
        if (err) return retry('getTrades', func_args, err)

        var trades = body.map(function(trade) {
          return {
            trade_id: trade.trade_id,
            time: new Date(trade.time).getTime(),
            size: Number(trade.size),
            price: Number(trade.price),
            side: trade.side
          }
        })
        trades.reverse()
        cb(null, trades)
      })
    },

    getBalance: function(opts, cb) {
      var func_args = [].slice.call(arguments)
      validateCredentials()

      if (so.debug) console.log('getBalance call')

      makeRequest('GET', '/accounts', null, function(err, resp, body) {
        if (err) return retry('getBalance', func_args, err)

        var balance = { asset: 0, currency: 0 }
        body.forEach(function(account) {
          if (account.currency === opts.currency) {
            balance.currency = account.balance
            balance.currency_hold = account.hold
          } else if (account.currency === opts.asset) {
            balance.asset = account.balance
            balance.asset_hold = account.hold
          }
        })
        cb(null, balance)
      })
    },

    getQuote: function(opts, cb) {
      // Check websocket cache first
      if (websocket_cache[opts.product_id]) {
        var ticker = websocket_cache[opts.product_id].ticker
        if (ticker.best_ask && ticker.best_bid) {
          cb(null, { bid: ticker.best_bid, ask: ticker.best_ask })
          return
        }
      }

      var func_args = [].slice.call(arguments)
      var path = '/products/' + opts.product_id + '/ticker'

      if (so.debug) console.log('getQuote call:', path)

      makePublicRequest('GET', path, function(err, resp, body) {
        if (err) return retry('getQuote', func_args, err)

        if (body.bid || body.ask) {
          cb(null, { bid: body.bid, ask: body.ask })
        } else {
          cb({ code: 'ENOTFOUND', body: opts.product_id + ' has no liquidity to quote' })
        }
      })
    },

    cancelOrder: function(opts, cb) {
      var func_args = [].slice.call(arguments)
      validateCredentials()

      if (so.debug) console.log('cancelOrder call:', opts.order_id)

      makeRequest('DELETE', '/orders/' + opts.order_id, null, function(err, resp, body) {
        if (body && (body.message === 'Order already done' || body.message === 'order not found' || body.message === 'NotFound')) {
          return cb()
        }
        if (err) return retry('cancelOrder', func_args, err)
        cb()
      })
    },

    buy: function(opts, cb) {
      var func_args = [].slice.call(arguments)
      validateCredentials()

      var orderParams = {
        product_id: opts.product_id,
        side: 'buy',
        size: opts.size
      }

      if (opts.order_type === 'taker') {
        orderParams.type = 'market'
      } else {
        orderParams.type = 'limit'
        orderParams.price = opts.price
        orderParams.post_only = opts.post_only !== false
        orderParams.time_in_force = 'GTT'
        orderParams.cancel_after = opts.cancel_after || 'day'
      }

      if (so.debug) console.log('buy call:', orderParams)

      makeRequest('POST', '/orders', orderParams, function(err, resp, body) {
        if (body && body.message === 'Insufficient funds') {
          return cb(null, {
            status: 'rejected',
            reject_reason: 'balance'
          })
        }
        if (body && body.message && body.message.match(/price/i)) {
          return cb(null, {
            status: 'rejected',
            reject_reason: 'price'
          })
        }
        if (err) return retry('buy', func_args, err)

        orders['~' + body.id] = body
        cb(null, body)
      })
    },

    sell: function(opts, cb) {
      var func_args = [].slice.call(arguments)
      validateCredentials()

      var orderParams = {
        product_id: opts.product_id,
        side: 'sell',
        size: opts.size
      }

      if (opts.order_type === 'taker') {
        orderParams.type = 'market'
      } else {
        orderParams.type = 'limit'
        orderParams.price = opts.price
        orderParams.post_only = opts.post_only !== false
        orderParams.time_in_force = 'GTT'
        orderParams.cancel_after = opts.cancel_after || 'day'
      }

      if (so.debug) console.log('sell call:', orderParams)

      makeRequest('POST', '/orders', orderParams, function(err, resp, body) {
        if (body && body.message === 'Insufficient funds') {
          return cb(null, {
            status: 'rejected',
            reject_reason: 'balance'
          })
        }
        if (body && body.message && body.message.match(/price/i)) {
          return cb(null, {
            status: 'rejected',
            reject_reason: 'price'
          })
        }
        if (err) return retry('sell', func_args, err)

        orders['~' + body.id] = body
        cb(null, body)
      })
    },

    getOrder: function(opts, cb) {
      // Check websocket cache first
      if (websocket_cache[opts.product_id] && websocket_cache[opts.product_id].orders['~' + opts.order_id]) {
        var order_cache = websocket_cache[opts.product_id].orders['~' + opts.order_id]
        if (so.debug) {
          console.log('getOrder websocket cache', order_cache)
        }
        cb(null, order_cache)
        return
      }

      var func_args = [].slice.call(arguments)
      validateCredentials()

      if (so.debug) console.log('getOrder call:', opts.order_id)

      makeRequest('GET', '/orders/' + opts.order_id, null, function(err, resp, body) {
        if (resp && resp.statusCode === 404) {
          // Order was cancelled, recall from cache
          body = orders['~' + opts.order_id]
          if (body) {
            body.status = 'done'
            body.done_reason = 'canceled'
          }
          return cb(null, body)
        }
        if (err) return retry('getOrder', func_args, err)
        cb(null, body)
      })
    },

    getCursor: function(trade) {
      return trade.trade_id
    }
  }

  return exchange
}
