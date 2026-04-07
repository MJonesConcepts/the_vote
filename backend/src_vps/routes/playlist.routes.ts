import { Router } from 'express';
import { playlistController } from '../controllers/playlist.controller.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { validate, createPlaylistSchema, updatePlaylistSchema, addPlaylistItemSchema, reorderPlaylistSchema } from '../middleware/validation.js';

const router = Router();

// List playlists (mine or public)
router.get('/', authenticate, playlistController.list.bind(playlistController));

// Public playlists (no auth required)
router.get('/public', optionalAuth, async (req, res, next) => {
  req.query.scope = 'public';
  return playlistController.list(req, res, next);
});

// Create playlist
router.post('/', authenticate, validate(createPlaylistSchema), playlistController.create.bind(playlistController));

// Get playlist detail
router.get('/:id', optionalAuth, playlistController.getById.bind(playlistController));

// Update playlist
router.patch('/:id', authenticate, validate(updatePlaylistSchema), playlistController.update.bind(playlistController));

// Delete playlist
router.delete('/:id', authenticate, playlistController.remove.bind(playlistController));

// Add video to playlist
router.post('/:id/items', authenticate, validate(addPlaylistItemSchema), playlistController.addItem.bind(playlistController));

// Reorder playlist items
router.patch('/:id/items/reorder', authenticate, validate(reorderPlaylistSchema), playlistController.reorder.bind(playlistController));

// Remove playlist item
router.delete('/items/:itemId', authenticate, playlistController.removeItem.bind(playlistController));

export default router;
