import mongoose from 'mongoose';
import validator from 'validator';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    unique: true,
    required: true,
    trim: true,
    lowercase: true,
    validator(value) {
      if (!validator.isEmail(value)) {
        throw new Error('Email is invalid')
      }
    }
  },
  activated: {
    type: Boolean,
    default: false,
  },
  activationToken: {
    type: String,
  },
  authProvider: {
    type: String,
    enum: ['local', 'google'], // Keep 'local' for existing users, but functionality is disabled
    default: 'google',
    required: true,
  },
  oauthId: {
    type: String,
    required: false,
  },
  oauthTokens: {
    accessToken: {
      type: String,
      required: false,
    },
    refreshToken: {
      type: String,
      required: false,
    },
    idToken: {
      type: String,
      required: false,
    },
    expiresAt: {
      type: Date,
      required: false,
    },
  },
  password: {
    type: String,
    required: false,
    minLength: 7,
    trim: true,
  },
  nativeLanguage: {
    type: String,
    required: true,
    trim: true,
    default: "ua",
  },
  foreignLanguage: {
    type: String,
    required: true,
    trim: true,
    default: "en",
  },
  questionsInQuiz: {
    type: Number,
    required: false,
    trim: true,
    min: 8,
    max: 20,
    default: 8,
  },
  questionsInQuizRepeat: {
    type: Number,
    required: false,
    trim: true,
    min: 8,
    max: 20,
    default: 8,
  },
  token: {
    type: String,
    required: false
  },
  avatar: {
    name: {
      type: String,
      required: false,
      max: 255,
    },
    path: {
      type: String,
      required: false,
      max: 255
    }
  }
}, {
  timestamps: true,
});

userSchema.methods.generateAuthToken = async function () {
  const user = this;
  const token = jwt.sign({ _id: user._id.toString() }, process.env.JWT_AUTH_SECRET);
  user.token = token;
  await user.save();
  return token;
}

userSchema.methods.isOAuthTokenExpired = function () {
  const user = this;
  if (!user.oauthTokens || !user.oauthTokens.expiresAt) {
    return true;
  }
  // Consider token expired if it expires in less than 5 minutes
  const fiveMinutesFromNow = new Date(Date.now() + 5 * 60 * 1000);
  return user.oauthTokens.expiresAt < fiveMinutesFromNow;
}

userSchema.methods.refreshOAuthToken = async function () {
  const user = this;

  if (!user.oauthTokens || !user.oauthTokens.refreshToken) {
    throw new Error('No refresh token available');
  }

  // Import CognitoManager dynamically to avoid circular dependency
  const CognitoManager = (await import('../services/cognito/index.js')).default;

  const tokenResponse = await CognitoManager.refreshAccessToken(user.oauthTokens.refreshToken);

  if (tokenResponse.error) {
    throw new Error('Failed to refresh OAuth token');
  }

  // Update tokens
  const expiresAt = new Date(Date.now() + (tokenResponse.expires_in * 1000));
  user.oauthTokens.accessToken = tokenResponse.access_token;
  user.oauthTokens.idToken = tokenResponse.id_token;
  user.oauthTokens.expiresAt = expiresAt;

  // Note: Cognito doesn't always return a new refresh token
  if (tokenResponse.refresh_token) {
    user.oauthTokens.refreshToken = tokenResponse.refresh_token;
  }

  await user.save();

  return {
    accessToken: tokenResponse.access_token,
    idToken: tokenResponse.id_token,
    expiresIn: tokenResponse.expires_in,
    expiresAt: expiresAt
  };
}

userSchema.statics.findByCredentials = async function (email, password) {
  throw new Error('Local authentication is not supported. Please login with Google.');
}

userSchema.pre('save', async function(next) {
  const user = this;

  // Only hash password if it exists and has been modified
  if (user.password && user.isModified('password')) {
    user.password = await bcrypt.hash(user.password, 8);
  }
});

const User = mongoose.model('User', userSchema);

export default User;