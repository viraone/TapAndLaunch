export interface ShowPerformerView {
  id: string;
  eventId: string;
  name: string;
  role: string | null;
  bio: string | null;
  instagram: string | null;
  photoUrl: string | null;
  position: number;
}

export interface ShowView {
  id: string;
  appId: string;
  title: string;
  description: string | null;
  location: string | null;
  startsAt: string;
  endsAt: string | null;
  capacity: number | null;
  ticketUrl: string | null;
  imageUrl: string | null;
  performers: ShowPerformerView[];
}

export interface EventManagerView {
  id: string;
  email: string;
  userId: string | null;
  createdAt: string;
}
