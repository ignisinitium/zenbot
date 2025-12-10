var { IncomingWebhook } = require('@slack/webhook')

module.exports = function slack (config) {
  var webhook = null

  if (config.webhook_url) {
    webhook = new IncomingWebhook(config.webhook_url)
  }

  var slack = {
    pushMessage: function(title, message) {
      if (!webhook) {
        console.error('\nerror: slack webhook_url not configured')
        return
      }

      webhook.send({
        text: title + ': ' + message
      })
        .catch(function(err) {
          console.error('\nerror: slack webhook')
          console.error(err)
        })
    }
  }
  return slack
}
