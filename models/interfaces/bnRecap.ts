import { Document, Model } from 'mongoose';
import { IUserDocument } from './user';

export interface IBnRecapDocument extends Document {
    user: IUserDocument;
    year: number;
    status: 'queued' | 'processing' | 'done' | 'failed';
    version?: number;
    isPublic: boolean;
    requestedBy?: IUserDocument;
    isBulk?: boolean;
    error?: string;
    queuedAt?: Date;
    startedAt?: Date;
    completedAt?: Date;
    stats?: any;
    createdAt?: Date;
    updatedAt?: Date;
}

export default interface IBnRecapModel extends Model<IBnRecapDocument> {}
