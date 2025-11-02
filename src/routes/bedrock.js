import { Router } from 'express';
import auth from '../middleware/auth.js';
import bedrockService from '../services/bedrock/index.js';
import { successDefaultResponse, failedDefaultResponse } from '../helpers/index.js';

const router = Router();

router.post('/api/bedrock/generate-sentences', auth, async (req, res) => {
  try {
    const { words } = req.body;

    if (!words || !Array.isArray(words)) {
      return res.status(400).send(failedDefaultResponse('Words array is required'));
    }

    if (words.length === 0) {
      return res.status(400).send(failedDefaultResponse('Words array cannot be empty'));
    }

    const sentences = await bedrockService.generateSentences(words);
    
    res.send(successDefaultResponse({
      sentences,
      count: sentences.length
    }));
  } catch (error) {
    console.error('Error in bedrock generate-sentences:', error);
    res.status(500).send(failedDefaultResponse('Failed to generate sentences'));
  }
});

export default router;