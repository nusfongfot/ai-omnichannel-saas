import { Injectable } from '@nestjs/common';
import { User } from '@prisma/client';
import { UserRepository } from './user.repository';

@Injectable()
export class UsersService {
  constructor(private readonly userRepo: UserRepository) {}

  async findByEmail(email: string): Promise<User | null> {
    return this.userRepo.findByEmail(email);
  }

  async findById(id: string): Promise<User | null> {
    return this.userRepo.findById(id);
  }

  async create(data: { email: string; name: string }): Promise<User> {
    return this.userRepo.create(data);
  }

  async updateProfile(id: string, name: string): Promise<User> {
    return this.userRepo.update(id, { name });
  }
}
