import express from 'express';
import User from '../models/user.js';
import auth from '../middleware/auth.js';
import { userFormatter, failedDefaultResponse, successDefaultResponse, randomHash } from '../helpers/index.js';
import CognitoManager from '../services/cognito/index.js';

const router = new express.Router();

router.post('/auth', async (req, res) => {
  try {
    const { code } = req.body;
    if (!code) throw new Error("Authorization code is required");

    const tokenResponse = await CognitoManager.exchangeCodeForToken(code);
    if (!tokenResponse.access_token) {
      throw new Error("No access token received from Cognito");
    }

    // Get user info from Cognito
    const userInfo = await CognitoManager.getUserInfo(tokenResponse.access_token);
    if (userInfo.error) {
      throw new Error("Failed to get user info from Cognito");
    }

    // Check if user exists by email
    let user = await User.findOne({ email: userInfo.email });

    // Calculate token expiration time
    const expiresAt = new Date(Date.now() + (tokenResponse.expires_in * 1000));

    if (!user) {
      // Create new user with Cognito data
      user = new User({
        name: userInfo.name || userInfo.username || userInfo.email.split('@')[0],
        email: userInfo.email,
        authProvider: 'google', // Gmail/Google authentication
        oauthId: userInfo.sub || userInfo.username, // Store OAuth provider's user ID
        oauthTokens: {
          accessToken: tokenResponse.access_token,
          refreshToken: tokenResponse.refresh_token,
          idToken: tokenResponse.id_token,
          expiresAt: expiresAt,
        },
        activated: true, // Auto-activate OAuth users
        nativeLanguage: "ua",
        foreignLanguage: "en",
      });

      await user.save();
    } else {
      // Update existing user's OAuth tokens
      user.oauthTokens = {
        accessToken: tokenResponse.access_token,
        refreshToken: tokenResponse.refresh_token,
        idToken: tokenResponse.id_token,
        expiresAt: expiresAt,
      };

      // Update OAuth ID if not set
      if (!user.oauthId && userInfo.sub) {
        user.oauthId = userInfo.sub || userInfo.username;
      }
      await user.save();
    }

    // Generate auth token
    const token = await user.generateAuthToken();

    res.status(200).send({
      user: userFormatter(user),
      token,
      expires_in: expiresAt
    });
  } catch (err) {
    res.status(400).send(failedDefaultResponse(err));
  }
});

router.post('/auth/refresh-oauth', auth, async (req, res) => {
  try {
    const user = req.user;

    // Check if token needs refresh
    if (!user.isOAuthTokenExpired()) {
      // Token is still valid, return existing token
      return res.status(200).send({
        message: 'Token is still valid',
        cognitoTokens: {
          accessToken: user.oauthTokens.accessToken,
          idToken: user.oauthTokens.idToken,
          expiresAt: user.oauthTokens.expiresAt
        }
      });
    }

    // Refresh the token
    const refreshedTokens = await user.refreshOAuthToken();

    res.status(200).send({
      message: 'Token refreshed successfully',
      cognitoTokens: refreshedTokens
    });
  } catch (err) {
    res.status(400).send(failedDefaultResponse(err));
  }
});

router.post('/auth/login', async (req, res) => {
  try {
    const user = await User.findByCredentials(req.body.email, req.body.password);

    if (process.env.RESTRICTED_AUTH && !user.activated) {
      res.status(200).send({
        message: "You request is in progress. You will get notification when the admit approve it."
      });
      return;
    }

    const token = await user.generateAuthToken();
    res.send({
      user: userFormatter(user),
      token
    });
  } catch (err) {
    res.status(400).send(failedDefaultResponse(err));
  }
});

router.post('/auth/logout', auth, async (req, res) => {
  try {
    // Clear auth token
    req.user.token = undefined;

    // Clear OAuth tokens on logout
    if (req.user.oauthTokens) {
      req.user.oauthTokens = {
        accessToken: undefined,
        refreshToken: undefined,
        idToken: undefined,
        expiresAt: undefined,
      };
    }

    await req.user.save();
    res.send(successDefaultResponse());
  } catch (err) {
    res.status(500).send(failedDefaultResponse(err));
  }
});

router.post('/auth/validate', auth, async (req, res) => {
  try {
    const user = req.user;

    // For Google OAuth users: check if OAuth token is expired or needs refresh
    if (user.isOAuthTokenExpired()) {
      try {
        // Attempt to refresh the OAuth token
        await user.refreshOAuthToken();
        // Token refreshed successfully
        return res.status(200).send({
          valid: true,
          message: 'Token validated and refreshed',
          user: userFormatter(user),
          tokenRefreshed: true
        });
      } catch (refreshError) {
        // Refresh failed - user needs to log in again
        return res.status(401).send({
          valid: false,
          message: 'Token refresh failed. Please log in again.',
          requiresLogin: true
        });
      }
    }

    // Token is still valid
    res.status(200).send({
      token: req.header('Authorization').trim().replace('Bearer ', ''),
      user: userFormatter(user),
    });
  } catch (err) {
    res.status(401).send({
      valid: false,
      message: 'Invalid token. Please log in again.',
      requiresLogin: true
    });
  }
});

router.get('/user/me', auth, async (req, res) => {
  try {
    res.status(200).send({
      user: userFormatter(req.user)
    });
  } catch (err) {
    res.status(500).send(failedDefaultResponse(err));
  }
});

export default router;