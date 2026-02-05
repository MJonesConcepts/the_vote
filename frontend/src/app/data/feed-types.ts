export type BaseItem = {
  id: string
  author: string
  authorAvatar: string
  timestamp: string
  text: string
  image?: string
  views?: number
  likes?: number
  dislikes?: number
  commentsCount?: number
  shares?: number
}

export type ResultOption = {
  text: string
  votes: number
  percentage: number
}

export type ResultItem = BaseItem & {
  options: ResultOption[]
  totalVotes: number
}

export type FeedItem =
  | ({ type: 'proposition' } & BaseItem)
  | ({ type: 'post' } & BaseItem)
  | ({ type: 'result' } & ResultItem)