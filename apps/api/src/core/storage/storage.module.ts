import { Global, Module } from '@nestjs/common';
import { MinioStorageService } from './minio-storage.service';
import { ObjectStoragePort } from './object-storage.port';

@Global()
@Module({
  providers: [
    MinioStorageService,
    {
      provide: ObjectStoragePort,
      useExisting: MinioStorageService,
    },
  ],
  exports: [MinioStorageService, ObjectStoragePort],
})
export class StorageModule {}
