const { CosmosClient } = require("@azure/cosmos");
const DataProvider = require("../../interfaces/user-data-provider");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const CommonMethod = require("../../utills/common-method");

class AzureDataProvider extends DataProvider {
  constructor(AZURE_CREDENTIALS) {
    super();
    this.client = new CosmosClient(AZURE_CREDENTIALS.AZURECOSMOSCONNECTIONSTRING);
    this.databaseName = AZURE_CREDENTIALS.AZURECOSMOSDBNAME || "chatbot";
    this.containerName = AZURE_CREDENTIALS["TABLE-BOT-USER"];
    this.containerBotUserRoles = AZURE_CREDENTIALS["TABLE-BOT-USER-ROLES"];
    this.CREDENTIALS = AZURE_CREDENTIALS;
    this.SMTP_USER = AZURE_CREDENTIALS["SMTPUSER"];
    this.transporter = nodemailer.createTransport({
      host: this.CREDENTIALS.SMTPHOST,
      port: this.CREDENTIALS.SMTPPORT,
      secure: false,
      auth: {
        user: this.CREDENTIALS.SMTPUSER,
        pass: this.CREDENTIALS.SMTPPASS,
      },
      tls: {
        rejectUnauthorized: false,
      },
    });
    this.JWT_SECRET = AZURE_CREDENTIALS["JWT-SECRET"];
  }

  async _getContainer(containerOtherName = "") {
    const database = this.client.database(this.databaseName);
    const container = database.container(
      containerOtherName ? containerOtherName : this.containerName
    );
    return container;
  }

  async registerUser(userData, isAdmin = false, uniqueId, context) {
    const logFileName = CommonMethod.getFileNameForLog()["USER_FILE"];
    try {
      await CommonMethod.writeNewLog(`${uniqueId} - [registerUser] Starting method`, logFileName);
      const container = await this._getContainer();
      await CommonMethod.writeNewLog(`${uniqueId} - [registerUser] Container retrieved`, logFileName);
      const userQuery = {
        query: "SELECT c.id, c.email, c.first_name FROM c WHERE c.email = @email",
        parameters: [{ name: "@email", value: userData?.email }],
      };
      await CommonMethod.writeNewLog(
        `${uniqueId} - [registerUser] Prepared query: ${JSON.stringify(userQuery)}`,
        logFileName
      );
      const { resources: userResource } = await container.items.query(userQuery).fetchAll();
      await CommonMethod.writeNewLog(
        `${uniqueId} - [registerUser] Query returned ${userResource.length} items`,
        logFileName
      );
      let userRes = userResource?.[0] || {};
      if (userRes?.email === userData?.email) {
        await CommonMethod.writeNewLog(`${uniqueId} - [registerUser] Email already exists`, logFileName);
        const error = new Error("User already exists with this email id.");
        error.isCustom = true;
        error.status = 409;
        throw error;
      }
      let data = { ...userData, createdAt: new Date(), updatedAt: new Date() };
      await CommonMethod.writeNewLog(`${uniqueId} - [registerUser] Prepared user data for creation`, logFileName);
      const { resource: createdItem } = await container.items.create(data);
      await CommonMethod.writeNewLog(`${uniqueId} - [registerUser] User created in container`, logFileName);
      const mailOptions = {
        from: this.SMTP_USER,
        to: userData.email,
        subject: `User New Added`,
        html: `<h1>Welcome to Company</h1> 
              <p>Dear ${userData.firstName},</p>
              <p>You have been added as a Live Chat on iPerfusion by an account administrator from your team.</p>
              <p>To access the platform, please click on the link below:</p>
              <a href="http:localhost:5173/forgot-password" target="_blank" style="color: #1a73e8; text-decoration: none; font-weight: bold;">Re-Set the password</a>`,
      };
      await CommonMethod.writeNewLog(
        `${uniqueId} - [registerUser] Prepared mailOptions: ${JSON.stringify({
          to: userData.email,
          subject: mailOptions.subject,
        })}`,
        logFileName
      );
      await this.transporter.sendMail(mailOptions);
      await CommonMethod.writeNewLog(`${uniqueId} - [registerUser] Email sent successfully`, logFileName);
      return "New user has been successfully registered.";
    } catch (error) {
      await CommonMethod.writeNewLog(
        `${uniqueId} - [registerUser] ❌ Error: ${error.message}`,
        logFileName
      );
      throw error;
    }
  }

  async validateRegisterUserOtp(data, uniqueId, context) {
    const logFileName = CommonMethod.getFileNameForLog()["USER_FILE"];
    try {
      await CommonMethod.writeNewLog(`${uniqueId} - [validateRegisterUserOtp] Starting method`, logFileName);
      const container = await this._getContainer();
      await CommonMethod.writeNewLog(`${uniqueId} - [validateRegisterUserOtp] Container retrieved`, logFileName);
      const querySpec = {
        query: `SELECT * FROM c WHERE c.email = @email`,
        parameters: [{ name: "@email", value: data.email }],
      };
      await CommonMethod.writeNewLog(
        `${uniqueId} - [validateRegisterUserOtp] Prepared query: ${JSON.stringify(querySpec)}`,
        logFileName
      );
      const { resources: userResources } = await container.items.query(querySpec).fetchAll();
      await CommonMethod.writeNewLog(
        `${uniqueId} - [validateRegisterUserOtp] Query returned ${userResources.length} items`,
        logFileName
      );
      const user = userResources?.[0];
      if (!user) {
        await CommonMethod.writeNewLog(`${uniqueId} - [validateRegisterUserOtp] User not found`, logFileName);
        const error = new Error("User not found.");
        error.isCustom = true;
        error.status = 404;
        throw error;
      }
      if (user?.invalidOtpAttempt == 3) {
        await CommonMethod.writeNewLog(
          `${uniqueId} - [validateRegisterUserOtp] Account locked for 24 hours after 3 failed OTP attempts`,
          logFileName
        );
        const expiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
        let updatedUser1 = {
          ...user,
          updatedAt: new Date(),
          expireDate: expiry,
          invalidOtpAttempt: 4,
        };
        await container.item(user.id, user.email).replace(updatedUser1);
        const error = new Error("Account locked for 24 hours after 3 failed OTP attempts.");
        error.isCustom = true;
        error.status = 403;
        throw error;
      } else if (user?.invalidOtpAttempt > 3) {
        await CommonMethod.writeNewLog(
          `${uniqueId} - [validateRegisterUserOtp] Account locked for 24 hours after 3 failed OTP attempts`,
          logFileName
        );
        const error = new Error("Account locked for 24 hours after 3 failed OTP attempts.");
        error.isCustom = true;
        error.status = 403;
        throw error;
      }
      if (user.otpExpiry) {
        const currentTime = new Date();
        const expiryTime = new Date(user.otpExpiry);
        if (currentTime > expiryTime) {
          await CommonMethod.writeNewLog(
            `${uniqueId} - [validateRegisterUserOtp] One Time Passcode has expired. Please request a new one.`,
            logFileName
          );
          const error = new Error("One Time Passcode has expired. Please request a new one.");
          error.isCustom = true;
          error.status = 400;
          throw error;
        }
      }
      if (user.otp != data.otp) {
        await CommonMethod.writeNewLog(`${uniqueId} - [validateRegisterUserOtp] Invalid One Time Passcode.`, logFileName);
        let invalidOtpAttempt = user.invalidOtpAttempt ? +user.invalidOtpAttempt : 0;
        invalidOtpAttempt++;
        const updatedUser2 = {
          ...user,
          updatedAt: new Date(),
          invalidOtpAttempt,
        };
        await container.item(user.id, user.email).replace(updatedUser2);
        const error = new Error("Invalid One Time Passcode.");
        error.isCustom = true;
        error.status = 400;
        throw error;
      }
      await CommonMethod.writeNewLog(`${uniqueId} - [validateRegisterUserOtp] OTP verified`, logFileName);
      delete user.otp;
      delete user.otpExpiry;
      const updatedUser = {
        ...user,
        updatedAt: new Date(),
        invalidOtpAttempt: 0,
      };
      await CommonMethod.writeNewLog(`${uniqueId} - [validateRegisterUserOtp] Updating user record`, logFileName);
      await container.item(user.id, user.email).replace(updatedUser);
      await CommonMethod.writeNewLog(`${uniqueId} - [validateRegisterUserOtp] User record updated`, logFileName);
      return "The One-Time Passcode has been successfully verified.";
    } catch (error) {
      await CommonMethod.writeNewLog(
        `${uniqueId} - [validateRegisterUserOtp] ❌ Error: ${error.message}`,
        logFileName
      );
      throw error;
    }
  }

  async loginUser(data, uniqueId, context) {
    const logFileName = CommonMethod.getFileNameForLog()["USER_FILE"];
    try {
      await CommonMethod.writeNewLog(`${uniqueId} - [loginUser] Starting method`, logFileName);
      const { email, password } = data;
      const container = await this._getContainer();
      await CommonMethod.writeNewLog(`${uniqueId} - [loginUser] Container retrieved`, logFileName);
      const querySpec = {
        query: `SELECT * FROM c WHERE c.email = @email`,
        parameters: [{ name: "@email", value: email }],
      };
      await CommonMethod.writeNewLog(
        `${uniqueId} - [loginUser] Prepared query: ${JSON.stringify(querySpec)}`,
        logFileName
      );
      const { resources: userResources } = await container.items.query(querySpec).fetchAll();
      await CommonMethod.writeNewLog(
        `${uniqueId} - [loginUser] Query returned ${userResources.length} items`,
        logFileName
      );
      const user = userResources?.[0];
      if (!user) {
        await CommonMethod.writeNewLog(`${uniqueId} - [loginUser] User not found`, logFileName);
        const error = new Error("User not found");
        error.isCustom = true;
        error.status = 404;
        throw error;
      }
      if (user?.expireDate) {
        const currentTime = new Date();
        const expiryTime = new Date(user.expireDate);
        if (!(currentTime > expiryTime)) {
          await CommonMethod.writeNewLog(
            `${uniqueId} - [loginUser] Account locked for 24 hours after 3 failed One time passcode attempts.`,
            logFileName
          );
          let error = new Error("Account locked for 24 hours after 3 failed One time passcode attempts.");
          error.isCustom = true;
          error.status = 423;
          throw error;
        }
      }
      const isPasswordValid = await bcrypt.compare(password, user.password);
      if (!isPasswordValid) {
        await CommonMethod.writeNewLog(`${uniqueId} - [loginUser] Invalid credentials`, logFileName);
        const error = new Error("Invalid credentials");
        error.isCustom = true;
        error.status = 400;
        throw error;
      }
      await CommonMethod.writeNewLog(`${uniqueId} - [loginUser] Password verified`, logFileName);
      delete user.password;
      const token = jwt.sign(
        { email: user.email, id: user.id, isCMSFrontUser: true },
        this.JWT_SECRET,
        { expiresIn: "24h" }
      );
      await CommonMethod.writeNewLog(`${uniqueId} - [loginUser] JWT token generated`, logFileName);
      return { ...user, token };
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - [loginUser] ❌ Error: ${error.message}`, logFileName);
      throw error;
    }
  }

  async getRoles(uniqueId, context) {
    const logFileName = CommonMethod.getFileNameForLog()["USER_FILE"];
    try {
      await CommonMethod.writeNewLog(`${uniqueId} - [getRoles] Starting method`, logFileName);
      const container = await this._getContainer(this.containerBotUserRoles);
      await CommonMethod.writeNewLog(`${uniqueId} - [getRoles] Container for roles retrieved`, logFileName);
      const querySpec = {
        query: "SELECT c.name, c.slug, c.id FROM c WHERE c.status = @status",
        parameters: [{ name: "@status", value: 1 }],
      };
      await CommonMethod.writeNewLog(
        `${uniqueId} - [getRoles] Prepared query: ${JSON.stringify(querySpec)}`,
        logFileName
      );
      const { resources } = await container.items.query(querySpec).fetchAll();
      await CommonMethod.writeNewLog(`${uniqueId} - [getRoles] Query returned ${resources.length} roles`, logFileName);
      return resources;
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - [getRoles] ❌ Error: ${error.message}`, logFileName);
      throw error;
    }
  }

  async resetEmailOtpSend(email, userData, uniqueId, context) {
    const logFileName = CommonMethod.getFileNameForLog()["USER_FILE"];
    try {
      await CommonMethod.writeNewLog(`${uniqueId} - [resetEmailOtpSend] Starting method`, logFileName);
      const container = await this._getContainer();
      await CommonMethod.writeNewLog(`${uniqueId} - [resetEmailOtpSend] Container retrieved`, logFileName);
      const querySpec = {
        query: "SELECT * FROM c WHERE c.email = @email",
        parameters: [{ name: "@email", value: email }],
      };
      await CommonMethod.writeNewLog(
        `${uniqueId} - [resetEmailOtpSend] Prepared query: ${JSON.stringify(querySpec)}`,
        logFileName
      );
      const { resources } = await container.items.query(querySpec).fetchAll();
      await CommonMethod.writeNewLog(
        `${uniqueId} - [resetEmailOtpSend] Query returned ${resources.length} items`,
        logFileName
      );
      const user = resources?.[0];
      if (!user) {
        await CommonMethod.writeNewLog(`${uniqueId} - [resetEmailOtpSend] User not found`, logFileName);
        const error = new Error("User not found");
        error.isCustom = true;
        error.status = 404;
        throw error;
      }
      if (user?.expireDate) {
        const currentTime = new Date();
        const expiryTime = new Date(user.expireDate);
        if (!(currentTime > expiryTime)) {
          await CommonMethod.writeNewLog(
            `${uniqueId} - [resetEmailOtpSend] Account locked for 24 hours after 3 failed One time passcode attempts.`,
            logFileName
          );
          const error = new Error("Account locked for 24 hours after 3 failed One time passcode attempts.");
          error.isCustom = true;
          error.status = 403;
          throw error;
        }
      }
      await CommonMethod.writeNewLog(`${uniqueId} - [resetEmailOtpSend] User found`, logFileName);
      const otp = Math.floor(100000 + Math.random() * 900000);
      await CommonMethod.writeNewLog(`${uniqueId} - [resetEmailOtpSend] Generated OTP: ${otp}`, logFileName);
      const expiry = new Date(Date.now() + 10 * 60 * 1000).toISOString();
      const updatedUser = {
        ...user,
        otp,
        updatedAt: new Date(),
        otpExpiry: expiry,
        invalidOtpAttempt: 0,
        expireDate: null,
      };
      await CommonMethod.writeNewLog(`${uniqueId} - [resetEmailOtpSend] Prepared updated user with OTP`, logFileName);
      await container.item(user.id, user.email).replace(updatedUser);
      await CommonMethod.writeNewLog(`${uniqueId} - [resetEmailOtpSend] User updated with OTP`, logFileName);
      const mailOptions = {
        from: this.SMTP_USER,
        to: email,
        subject: "Reset Password One Time Passcode",
        html: `<h1>Reset Password</h1>\n              <p>Your One-Time Passcode for password reset is: <strong>${otp}</strong></p>`,
      };
      await CommonMethod.writeNewLog(
        `${uniqueId} - [resetEmailOtpSend] Prepared mailOptions: ${JSON.stringify({ to: email, subject: mailOptions.subject })}`,
        logFileName
      );
      await this.transporter.sendMail(mailOptions);
      await CommonMethod.writeNewLog(`${uniqueId} - [resetEmailOtpSend] OTP email sent`, logFileName);
      return "One-Time Passcode has been sent to your email.";
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - [resetEmailOtpSend] ❌ Error: ${error.message}`, logFileName);
      throw error;
    }
  }

  async resetPassword(data, uniqueId, context) {
    const logFileName = CommonMethod.getFileNameForLog()["USER_FILE"];
    try {
      await CommonMethod.writeNewLog(`${uniqueId} - [resetPassword] Starting method`, logFileName);
      const container = await this._getContainer();
      await CommonMethod.writeNewLog(`${uniqueId} - [resetPassword] Container retrieved`, logFileName);
      const querySpec = {
        query: "SELECT * FROM c WHERE c.email = @email",
        parameters: [{ name: "@email", value: data.email }],
      };
      await CommonMethod.writeNewLog(
        `${uniqueId} - [resetPassword] Prepared query: ${JSON.stringify(querySpec)}`,
        logFileName
      );
      const { resources } = await container.items.query(querySpec).fetchAll();
      await CommonMethod.writeNewLog(`${uniqueId} - [resetPassword] Query returned ${resources.length} items`, logFileName);
      const user = resources?.[0];
      if (!user) {
        await CommonMethod.writeNewLog(`${uniqueId} - [resetPassword] User not found`, logFileName);
        const error = new Error("User not found");
        error.isCustom = true;
        throw error;
      }
      await CommonMethod.writeNewLog(`${uniqueId} - [resetPassword] User found`, logFileName);
      const hashedPassword = await bcrypt.hash(data.password, 10);
      await CommonMethod.writeNewLog(`${uniqueId} - [resetPassword] Password hashed`, logFileName);
      const updatedUser = {
        ...user,
        password: hashedPassword,
        updatedAt: new Date(),
      };
      await CommonMethod.writeNewLog(
        `${uniqueId} - [resetPassword] Prepared updated user with new password`,
        logFileName
      );
      await container.item(user.id, user.email).replace(updatedUser);
      await CommonMethod.writeNewLog(`${uniqueId} - [resetPassword] User record updated with new password`, logFileName);
      return "Password reset successfully";
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - [resetPassword] ❌ Error: ${error.message}`, logFileName);
      throw error;
    }
  }

  async getUserList(userId, options, uniqueId, context) {
    const logFileName = CommonMethod.getFileNameForLog()["USER_FILE"] || "azure-user-log";
    try {
      await CommonMethod.writeNewLog(`${uniqueId} - [getUserList] Starting method`, logFileName);
      const container = await this._getContainer();
      await CommonMethod.writeNewLog(`${uniqueId} - [getUserList] Container retrieved`, logFileName);
      const pageNo = parseInt(options.pageNo) || 1;
      const perPage = parseInt(options.perPage) || 10;
      const searchTerm = options.searchText ? options.searchText.trim() : "";
      const searchNumber = isNaN(Number(searchTerm)) ? null : Number(searchTerm);
      let whereClauses = [];
      let parameters = [
        { name: "@offset", value: (pageNo - 1) * perPage },
        { name: "@limit", value: perPage },
      ];
      if (searchTerm) {
        let searchConditions = [];
        searchConditions.push("CONTAINS(c.firstName, @searchTerm)");
        searchConditions.push("CONTAINS(c.lastName, @searchTerm)");
        searchConditions.push("CONTAINS(c.email, @searchTerm)");
        searchConditions.push("CONTAINS(c.phone, @searchTerm)");
        parameters.push({ name: "@searchTerm", value: searchTerm });
        if (searchNumber !== null) {
          searchConditions.push("c.phone = @searchNumber");
          parameters.push({ name: "@searchNumber", value: searchNumber });
        }
        if (["admin"].includes(searchTerm.toLowerCase())) {
          searchConditions.push("c.isAdmin = @searchStatus");
          parameters.push({ name: "@searchStatus", value: true });
        } else if (["trainer"].includes(searchTerm.toLowerCase())) {
          searchConditions.push("c.isAdmin = @searchStatus");
          parameters.push({ name: "@searchStatus", value: false });
        }
        whereClauses.push(`(${searchConditions.join(" OR ")})`);
      }
      const whereClause = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";
      await CommonMethod.writeNewLog(`${uniqueId} - [getUserList] WHERE clause: ${whereClause}`, logFileName);
      const countQuery = {
        query: `SELECT VALUE COUNT(1) FROM c ${whereClause}`,
        parameters: parameters.filter((p) => p.name !== "@offset" && p.name !== "@limit"),
      };
      await CommonMethod.writeNewLog(
        `${uniqueId} - [getUserList] Prepared count query: ${JSON.stringify(countQuery)}`,
        logFileName
      );
      const dataQuery = {
        query: `SELECT * FROM c\n${whereClause}\nORDER BY c.id\nOFFSET @offset LIMIT @limit`,
        parameters,
      };
      await CommonMethod.writeNewLog(
        `${uniqueId} - [getUserList] Prepared data query: ${JSON.stringify(dataQuery)}`,
        logFileName
      );
      const [countResult, dataResult] = await Promise.all([
        container.items.query(countQuery).fetchAll(),
        container.items.query(dataQuery).fetchAll(),
      ]);
      await CommonMethod.writeNewLog(`${uniqueId} - [getUserList] Executed both queries`, logFileName);
      const totalCount = countResult.resources[0];
      const size = Math.ceil(totalCount / perPage);
      await CommonMethod.writeNewLog(`${uniqueId} - [getUserList] totalCount: ${totalCount}, size: ${size}`, logFileName);
      return {
        data: dataResult.resources,
        totalCount,
        page: pageNo,
        size,
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - [getUserList] ❌ Error: ${error.message}`, logFileName);
      console.error("Error fetching user list:", error);
      throw error;
    }
  }

  async deleteUser(userId, uniqueId, context) {
    const logFileName = CommonMethod.getFileNameForLog()["USER_FILE"] || "azure-user-log";

    context.log("userId:", userId);
    try {
      await CommonMethod.writeNewLog(`${uniqueId} - [deleteUser] Starting method`, logFileName);
      const container = await this._getContainer();
      await CommonMethod.writeNewLog(`${uniqueId} - [deleteUser] Container retrieved`, logFileName);
      const querySpec = {
        query: "SELECT * FROM c WHERE c.id = @id",
        parameters: [{ name: "@id", value: userId.get('id') }],
      };
      await CommonMethod.writeNewLog(
        `${uniqueId} - [deleteUser] Prepared query: ${JSON.stringify(querySpec)}`,
        logFileName
      );
      const { resources } = await container.items.query(querySpec).fetchAll();
      await CommonMethod.writeNewLog(
        `${uniqueId} - [deleteUser] Query returned ${resources.length} items`,
        logFileName
      );
      const user = resources?.[0];
      if (!user) {
        await CommonMethod.writeNewLog(`${uniqueId} - [deleteUser] User not found`, logFileName);
        const error = new Error("User not found");
        error.isCustom = true;
        throw error;
      }
      await container.item(user.id, user.email).delete();
      await CommonMethod.writeNewLog(`${uniqueId} - [deleteUser] User deleted successfully`, logFileName);
      return "User deleted successfully";
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - [deleteUser] ❌ Error: ${error.message}`, logFileName);
      console.error("Error deleting user:", error);
      throw error;
    }
  }

  async editUser(userData, uniqueId, context) {
    const logFileName = CommonMethod.getFileNameForLog()["USER_FILE"] || "azure-user-log";
    try {
      await CommonMethod.writeNewLog(`${uniqueId} - [editUser] Starting method`, logFileName);
      const container = await this._getContainer();
      await CommonMethod.writeNewLog(`${uniqueId} - [editUser] Container retrieved`, logFileName);
      const querySpec = {
        query: "SELECT * FROM c WHERE c.email = @email AND c.id != @id",
        parameters: [
          { name: "@email", value: userData.email },
          { name: "@id", value: userData.id },
        ],
      };
      await CommonMethod.writeNewLog(
        `${uniqueId} - [editUser] Prepared duplicate email check query: ${JSON.stringify(querySpec)}`,
        logFileName
      );
      const { resources: existingUsers } = await container.items.query(querySpec).fetchAll();
      await CommonMethod.writeNewLog(
        `${uniqueId} - [editUser] Duplicate check returned ${existingUsers.length} items`,
        logFileName
      );
      if (existingUsers.length > 0) {
        await CommonMethod.writeNewLog(`${uniqueId} - [editUser] Duplicate email found`, logFileName);
        const error = new Error("Another user with this email already exists.");
        error.isCustom = true;
        throw error;
      }
      const { resources: users } = await container.items
        .query({
          query: "SELECT * FROM c WHERE c.id = @id",
          parameters: [{ name: "@id", value: userData.id }],
        })
        .fetchAll();
      await CommonMethod.writeNewLog(
        `${uniqueId} - [editUser] Fetched current user; found ${users.length} items`,
        logFileName
      );
      const user = users[0];
      if (!user) {
        await CommonMethod.writeNewLog(`${uniqueId} - [editUser] User not found`, logFileName);
        const error = new Error("User not found.");
        error.isCustom = true;
        throw error;
      }
      const isEmailChanged = user.email !== userData.email;
      const updatedUser = {
        firstName: userData.firstName,
        lastName: userData.lastName,
        email: userData.email,
        roleId: userData.roleId,
        isAdmin: userData.isAdmin,
        updatedAt: new Date().toISOString(),
      };
      await CommonMethod.writeNewLog(
        `${uniqueId} - [editUser] Prepared updated user data: ${JSON.stringify(updatedUser)}`,
        logFileName
      );
      let newUpdatedUser;
      if (isEmailChanged) {
        await CommonMethod.writeNewLog(
          `${uniqueId} - [editUser] Email changed, creating new item and deleting old one`,
          logFileName
        );
        await container.item(user.id, user.email).delete();
        newUpdatedUser = await container.items.create({ ...user, ...updatedUser });
      } else {
        await CommonMethod.writeNewLog(
          `${uniqueId} - [editUser] Email unchanged; replacing current item`,
          logFileName
        );
        newUpdatedUser = await container.item(userData.id, userData.email).replace({ ...user, ...updatedUser });
      }
      await CommonMethod.writeNewLog(`${uniqueId} - [editUser] User updated successfully`, logFileName);
      return newUpdatedUser.resource;
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - [editUser] ❌ Error: ${error.message}`, logFileName);
      console.error("Error updating user:", error);
      throw error;
    }
  }

  async changePassword(userData, uniqueId, context) {
    const logFileName = CommonMethod.getFileNameForLog()["USER_FILE"] || "user-data-log";
    try {
      await CommonMethod.writeNewLog(`${uniqueId} - [changePassword] Starting method`, logFileName);
      let { id, email, password, confirmPassword, currentPassword } = userData;
      const container = await this._getContainer();
      const querySpec = {
        query: 'SELECT * FROM c WHERE c.id = @id AND c.email = @email',
        parameters: [
          { name: '@id', value: id },
          { name: '@email', value: email }
        ]
      };
      const { resources: users } = await container.items.query(querySpec).fetchAll();
      const user = users[0];
      if (!user) {
        let error = new Error("User not found.");
        error.isCustom = true;
        error.status = 404;
        throw error;
      }
      const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.password);
      if (!isCurrentPasswordValid) {
        let error = new Error("Current password is incorrect.");
        error.isCustom = true;
        error.status = 400;
        throw error;
      }
      if (password !== confirmPassword) {
        let error = new Error("New password and confirm password do not match.");
        error.status = 400;
        error.isCustom = true;
        throw error;
      }
      try {
        const passwordRules = [
          { regex: /.{8,}/, message: "Password must be at least 8 characters long." },
          { regex: /[A-Z]/, message: "Password must contain at least one uppercase letter." },
          { regex: /[a-z]/, message: "Password must contain at least one lowercase letter." },
          { regex: /[0-9]/, message: "Password must contain at least one digit." },
          { regex: /[^A-Za-z0-9]/, message: "Password must contain at least one special character." }
        ];
        for (const rule of passwordRules) {
          if (!rule.regex.test(password)) {
            let error = new Error(rule.message);
            error.isCustom = true;
            throw error;
          }
        }
      } catch (validationError) {
        await CommonMethod.writeNewLog(`${uniqueId} - [changePassword] ❌ Password validation failed: ${validationError.message}`, logFileName);
        throw validationError;
      }
      const hashedPassword = await bcrypt.hash(password, 10);
      await CommonMethod.writeNewLog(`${uniqueId} - [changePassword] Password hashed successfully.`, logFileName);
      user.password = hashedPassword;
      user.updatedAt = new Date().toISOString();
      await CommonMethod.writeNewLog(
        `${uniqueId} - [changePassword] Prepared user update for changePassword: ${JSON.stringify({ id, email })}`,
        logFileName
      );
      await container.item(user.id, user.email).replace(user);
      await CommonMethod.writeNewLog(`${uniqueId} - [changePassword] Password changed successfully.`, logFileName);
      return "Password changed successfully.";
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - [changePassword] ❌ Error in changePassword: ${error.message}`, logFileName);
      throw error;
    }
  }

  async authUser(request, context) {
    const logFileName = CommonMethod.getFileNameForLog()["USER_FILE"] || "azure-user-log";
    let token = request.headers['authorization'] || (request.headers.get && request.headers.get('authorization'));
    if (!token) {
      await CommonMethod.writeNewLog(` - [authUser] Token missing`, logFileName);
      context.log('Token missing');
      return null;
    }
    try {
      const decoded = await jwt.verify(token, this.JWT_SECRET);
      await CommonMethod.writeNewLog(` - [authUser] Token verified`, logFileName);
      if (!decoded || !decoded.email) {
        await CommonMethod.writeNewLog(` - [authUser] Invalid token - missing email`, logFileName);
        context.log('Token invalid - missing email');
        return null;
      }
      const container = await this._getContainer();
      await CommonMethod.writeNewLog(` - [authUser] Container retrieved`, logFileName);
      const querySpec = {
        query: `SELECT c.id, c.email, c.firstName, c.lastName, c.phone, c.password, c.isAdmin, c.isSuperAdmin FROM c WHERE c.email = @email`,
        parameters: [{ name: "@email", value: decoded.email }],
      };
      await CommonMethod.writeNewLog(` - [authUser] Prepared query: ${JSON.stringify(querySpec)}`, logFileName);
      const { resources: userResources } = await container.items.query(querySpec).fetchAll();
      await CommonMethod.writeNewLog(` - [authUser] Query returned ${userResources.length} items`, logFileName);
      const user = userResources?.[0];
      if (!user) {
        await CommonMethod.writeNewLog(` - [authUser] User not found`, logFileName);
        context.log('User not found');
        return null;
      }
      context.user = decoded;
      await CommonMethod.writeNewLog(` - [authUser] User authenticated successfully`, logFileName);
      return user;
    } catch (err) {
      await CommonMethod.writeNewLog(` - [authUser] ❌ Error: ${err.message}`, logFileName);
      context.log('Token invalid');
      return null;
    }
  }

}

module.exports = AzureDataProvider;