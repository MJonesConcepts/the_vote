import type { ResultItem } from './feed-types.js'

export const resultsData: ResultItem[] = [
  {
    id: 'PR-00001D',
    author: 'Danny Soto',
    authorAvatar: '/users/Danny_Soto.png',
    timestamp: '1d',
    text: 'Is automation ultimately creating mass unemployment?',
    image: '/props/automation.png',
    options: [
      { text: 'Yes', votes: 320, percentage: 64 },
      { text: 'No', votes: 120, percentage: 24 },
      { text: 'Unsure', votes: 60, percentage: 12 },
    ],
    totalVotes: 500,
    views: 1243,
    likes: 380,
    dislikes: 22,
    commentsCount: 97,
    shares: 41,
  },
  {
    id: 'PR-00001D',
    author: 'Ghada Ali',
    authorAvatar: '/users/Ghada_Ali.png',
    timestamp: '4d',
    text: 'Does the general public benefit from censorship?',
    image: '/props/censorship.png',
    options: [
      { text: 'Yes', votes: 90, percentage: 18 },
      { text: 'No', votes: 340, percentage: 68 },
      { text: 'Unsure', votes: 70, percentage: 14 },
    ],
    totalVotes: 375,
    views: 2000,
    likes: 468,
    dislikes: 6,
    commentsCount: 103,
    shares: 33,
  },
  // add more...
]