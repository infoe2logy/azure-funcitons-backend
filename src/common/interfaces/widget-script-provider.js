class WidgetScriptConfigurationProvider {
    
    // Get general and bot setting details
    async getWidgetscriptPrechatDetails() {   }
    
    // update general and bot setting details
    async savePrechatResponse() {   }

 // get ChatConversationDetails
    async getChatConversationDetails() {   }

    async chatConversation(data) {   }

    async sendEmail(data) {   }
    async userLogin(data) {   }
    
    async userSignup(data) {   }
    async userOTPVerify(data) {   }

   async validateRecaptcha(data) {   }

   async previousChatHideOrShow(data) {   }

   async chatWidgetAuthentication(data) {   }

   async resendEmailOtp(data,logFileName) {   }

   async userResponse(data) {   }

   async languageChange(labels,sourceLanguage,targetLanguage, logFileName, uniqueId,res) {
    }
  }
  
  module.exports = WidgetScriptConfigurationProvider;