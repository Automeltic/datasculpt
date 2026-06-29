export interface User {
  /** faker:uuid */
  id: string;
  /** faker:fullName */
  name: string;
  /** faker:email */
  email: string;
  age: number;
  isActive: boolean;
  createdAt: Date;
  profile: {
    bio: string;
    score: number;
  };
  tags: string[];
}