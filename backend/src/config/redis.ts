import Redis from 'ioredis';
import config from './index.js';

let redis: Redis | null = null;

export const getRedisClient = (): Redis => {
  if (!config.redisEnabled) {
    throw new Error('Redis is disabled');
  }
  if (!redis) {
    redis = new Redis(config.redisUrl, {
      maxRetriesPerRequest: 3,
      retryStrategy(times) {
        const delay = Math.min(times * 50, 2000);
        return delay;
      },
      lazyConnect: true,
    });

    redis.on('connect', () => {
      console.log('✅ Redis connected');
    });

    redis.on('error', (err) => {
      console.error('❌ Redis error:', err);
    });
  }

  return redis;
};

// Cache helper functions
export const cacheHelpers = {
  async get<T>(key: string): Promise<T | null> {
    try {
      if (!config.redisEnabled) return null;
      const client = getRedisClient();
      const data = await client.get(key);
      return data ? JSON.parse(data) : null;
    } catch (error) {
      if (config.redisEnabled) {
        console.error('Cache get error:', error);
      }
      return null;
    }
  },

  async set(key: string, value: any, ttlSeconds: number = 3600): Promise<void> {
    try {
      if (!config.redisEnabled) return;
      const client = getRedisClient();
      await client.setex(key, ttlSeconds, JSON.stringify(value));
    } catch (error) {
      if (config.redisEnabled) {
        console.error('Cache set error:', error);
      }
    }
  },

  async del(key: string): Promise<void> {
    try {
      if (!config.redisEnabled) return;
      const client = getRedisClient();
      await client.del(key);
    } catch (error) {
      if (config.redisEnabled) {
        console.error('Cache delete error:', error);
      }
    }
  },

  async delPattern(pattern: string): Promise<void> {
    try {
      if (!config.redisEnabled) return;
      const client = getRedisClient();
      const keys = await client.keys(pattern);
      if (keys.length > 0) {
        await client.del(...keys);
      }
    } catch (error) {
      if (config.redisEnabled) {
        console.error('Cache delete pattern error:', error);
      }
    }
  },

  async incr(key: string): Promise<number> {
    try {
      if (!config.redisEnabled) return 0;
      const client = getRedisClient();
      return await client.incr(key);
    } catch (error) {
      if (config.redisEnabled) {
        console.error('Cache incr error:', error);
      }
      return 0;
    }
  },

  // Online users tracking
  async setUserOnline(userId: string): Promise<void> {
    try {
      if (!config.redisEnabled) return;
      const client = getRedisClient();
      await client.sadd('online_users', userId);
      await client.setex(`user:${userId}:last_seen`, 300, Date.now().toString());
    } catch (error) {
      if (config.redisEnabled) {
        console.error('Cache set user online error:', error);
      }
    }
  },

  async setUserOffline(userId: string): Promise<void> {
    try {
      if (!config.redisEnabled) return;
      const client = getRedisClient();
      await client.srem('online_users', userId);
    } catch (error) {
      if (config.redisEnabled) {
        console.error('Cache set user offline error:', error);
      }
    }
  },

  async isUserOnline(userId: string): Promise<boolean> {
    try {
      if (!config.redisEnabled) return false;
      const client = getRedisClient();
      return (await client.sismember('online_users', userId)) === 1;
    } catch (error) {
      if (config.redisEnabled) {
        console.error('Cache is user online error:', error);
      }
      return false;
    }
  },

  async getOnlineUsers(): Promise<string[]> {
    try {
      if (!config.redisEnabled) return [];
      const client = getRedisClient();
      return await client.smembers('online_users');
    } catch (error) {
      if (config.redisEnabled) {
        console.error('Cache get online users error:', error);
      }
      return [];
    }
  },
};

export default getRedisClient;
