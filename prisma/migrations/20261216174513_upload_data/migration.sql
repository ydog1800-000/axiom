-- CreateTable
CREATE TABLE "uploaded_file_data" (
    "fileId" TEXT NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "uploaded_file_data_pkey" PRIMARY KEY ("fileId")
);

-- AddForeignKey
ALTER TABLE "uploaded_file_data" ADD CONSTRAINT "uploaded_file_data_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "uploaded_files"("id") ON DELETE CASCADE ON UPDATE CASCADE;
