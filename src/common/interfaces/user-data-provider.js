
class UserDataProvider {
  
    async registerUser(userData) {}

    async validateRegisterUserOtp(data){}

    async loginUser(userData) {}

    async getRoles() {}

    async resetEmailOtpSend(email) {}

    async resetPassword(userData) {}

    async getUserList(userId,data) {}

    async deleteUser(userData) {}

    async editUser(userData) {}

    async authUser(req,res,next){}

    async changePassword(req,res,next){}

    async scriptExecuteUpdateAllUsers() {}
  }
  
  module.exports = UserDataProvider;