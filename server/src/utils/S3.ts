import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  CopyObjectCommand,
  PutObjectCommandInput,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import dotenv from 'dotenv'
import fs from 'fs'
import path from 'path'
import { v4 as uuidv4 } from 'uuid'
import logger from '../logger/logger'

dotenv.config()

// Type definitions
interface UploadedFile {
  originalname: string
  mimetype: string
  path: string
  size: number
}

interface UploadOptions {
  metadata?: Record<string, string>
  acl?: string
  cacheControl?: string
  contentDisposition?: string
  width?: number
  height?: number
}

interface ListFilesOptions {
  maxResults?: number
  continuationToken?: string
}

interface R2Response<T> {
  success: boolean
  data?: T
  error?: string
}

// Configure R2 (S3-compatible) client
const r2Client = new S3Client({
  region: process.env.R2_REGION || 'auto',
  endpoint: process.env.R2_PUBLIC_URL,
  credentials: process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY
    ? {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      }
    : undefined,
  forcePathStyle: true, // Required for R2
})

const BUCKET_NAME = process.env.R2_BUCKET_NAME

// Upload file to R2
export const uploadToR2 = async (
  file: UploadedFile,
  folder: string = 'lms-king',
  options: UploadOptions = {}
): Promise<R2Response<any>> => {
  try {
    // Generate unique filename
    const fileExtension = path.extname(file.originalname)
    const fileName = `${uuidv4()}${fileExtension}`
    const key = `${folder}/${fileName}`

    // Read file content
    const fileContent = fs.readFileSync(file.path)

    // Upload parameters
    const uploadParams: PutObjectCommandInput = {
      Bucket: BUCKET_NAME,
      Key: key,
      Body: fileContent,
      ContentType: file.mimetype,
      Metadata: {
        originalName: file.originalname,
        uploadedAt: new Date().toISOString(),
        ...options.metadata,
      },
    }

    // Add additional options
    if (options.acl) uploadParams.ACL = options.acl as any
    if (options.cacheControl) uploadParams.CacheControl = options.cacheControl
    if (options.contentDisposition)
      uploadParams.ContentDisposition = options.contentDisposition

    const command = new PutObjectCommand(uploadParams)

    logger.info(`Uploading file to R2: ${key}`)
    logger.info(`File size: ${file.size} bytes, Content type: ${file.mimetype}`)

    const result = await r2Client.send(command)

    // Generate public URL
    const publicUrl = `${
      process.env.R2_PUBLIC_URL || process.env.R2_ENDPOINT
    }/${BUCKET_NAME}/${key}`

    logger.info(`R2 Upload successful - Key: ${key}, Public URL: ${publicUrl}`)

    return {
      success: true,
      data: {
        key: key,
        public_id: key, // For compatibility with existing code
        secure_url: publicUrl,
        url: publicUrl,
        format: fileExtension.replace('.', ''),
        width: options.width || null,
        height: options.height || null,
        bytes: file.size,
        size: file.size,
        created_at: new Date().toISOString(),
        etag: result.ETag,
        versionId: result.VersionId,
      },
    }
  } catch (err: any) {
    logger.error('R2 upload error:', err)
    return {
      success: false,
      error: err?.message || 'Unknown error occurred',
    }
  }
}

// Delete file from R2
export const deleteFromR2 = async (key: string): Promise<R2Response<any>> => {
  try {
    const deleteParams = {
      Bucket: BUCKET_NAME,
      Key: key,
    }

    const command = new DeleteObjectCommand(deleteParams)
    await r2Client.send(command)

    logger.info(`File deleted from R2: ${key}`)

    return {
      success: true,
      data: {
        result: 'ok',
        deleted: true,
        key: key,
      },
    }
  } catch (err: any) {
    logger.error('R2 delete error:', err)
    return {
      success: false,
      error: err?.message || 'Unknown error occurred',
    }
  }
}

// Get file info from R2
export const getR2Info = async (key: string): Promise<R2Response<any>> => {
  try {
    const headParams = {
      Bucket: BUCKET_NAME,
      Key: key,
    }

    const command = new HeadObjectCommand(headParams)
    const result = await r2Client.send(command)

    return {
      success: true,
      data: {
        key: key,
        size: result.ContentLength,
        contentType: result.ContentType,
        lastModified: result.LastModified,
        etag: result.ETag,
        metadata: result.Metadata || {},
      },
    }
  } catch (err: any) {
    logger.error('R2 info error:', err)
    return {
      success: false,
      error: err?.message || 'Unknown error occurred',
    }
  }
}

// Generate presigned URL for file access
export const getPresignedUrl = async (
  key: string,
  expiresIn: number = 3600
): Promise<R2Response<any>> => {
  try {
    const command = new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
    })

    const presignedUrl = await getSignedUrl(r2Client, command, { expiresIn })

    logger.info(`Generated presigned URL for key: ${key}, expires in: ${expiresIn}s`)

    return {
      success: true,
      data: {
        presignedUrl: presignedUrl,
        expiresIn: expiresIn,
      },
    }
  } catch (err: any) {
    logger.error('R2 presigned URL error:', err)
    return {
      success: false,
      error: err?.message || 'Unknown error occurred',
    }
  }
}
  
// Generate optimized image URL (for compatibility with existing code)
export const getOptimizedImageUrl = (
  key: string,
  options: Record<string, any> = {}
): string => {
  // For R2, we'll return the direct URL since R2 doesn't have built-in transformations
  // You might want to implement image optimization using a service like Cloudflare Image Resizing
  const baseUrl = process.env.R2_PUBLIC_URL || process.env.R2_ENDPOINT
  return `${baseUrl}/${BUCKET_NAME}/${key}`
}

// Generate video thumbnail (placeholder - would need additional service)
export const generateVideoThumbnail = async (
  key: string,
  time: number = 10
): Promise<R2Response<any>> => {
  try {
    // This would require a separate video processing service
    // For now, return a placeholder response
    logger.warn(`Video thumbnail generation requested for key: ${key}, but service not implemented`)
    return {
      success: false,
      error:
        'Video thumbnail generation requires additional video processing service',
    }
  } catch (err: any) {
    logger.error('Video thumbnail generation error:', err)
    return {
      success: false,
      error: err?.message || 'Unknown error occurred',
    }
  }
}

// List files in a folder
export const listR2Files = async (
  folder: string,
  options: ListFilesOptions = {}
): Promise<R2Response<any>> => {
  try {
    const listParams: {
      Bucket: string | undefined
      Prefix: string
      MaxKeys: number
      ContinuationToken?: string
    } = {
      Bucket: BUCKET_NAME,
      Prefix: folder,
      MaxKeys: options.maxResults || 1000,
    }

    if (options.continuationToken) {
      listParams.ContinuationToken = options.continuationToken
    }

    const command = new ListObjectsV2Command(listParams)
    const result = await r2Client.send(command)

    const files = (result.Contents || []).map((obj: any) => ({
      key: obj.Key,
      size: obj.Size,
      lastModified: obj.LastModified,
      etag: obj.ETag,
    }))

    logger.info(`Listed ${files.length} files from R2 folder: ${folder}`)

    return {
      success: true,
      data: {
        files: files,
        isTruncated: result.IsTruncated,
        nextContinuationToken: result.NextContinuationToken,
      },
    }
  } catch (err: any) {
    logger.error('R2 list files error:', err)
    return {
      success: false,
      error: err?.message || 'Unknown error occurred',
    }
  }
}

// Copy file within R2
export const copyR2File = async (
  sourceKey: string,
  destinationKey: string
): Promise<R2Response<any>> => {
  try {
    const copyParams = {
      Bucket: BUCKET_NAME,
      CopySource: `${BUCKET_NAME}/${sourceKey}`,
      Key: destinationKey,
    }

    const command = new CopyObjectCommand(copyParams)
    const result = await r2Client.send(command)

    logger.info(`File copied in R2: ${sourceKey} -> ${destinationKey}`)

    return {
      success: true,
      data: {
        copied: true,
        sourceKey: sourceKey,
        destinationKey: destinationKey,
        etag: result.CopyObjectResult?.ETag,
      },
    }
  } catch (err: any) {
    logger.error('R2 copy file error:', err)
    return {
      success: false,
      error: err?.message || 'Unknown error occurred',
    }
  }
}

// Initialize R2 connection
const connectR2 = async (): Promise<boolean> => {
  try {
    // Test connection by listing objects
    const command = new ListObjectsV2Command({
      Bucket: BUCKET_NAME,
      MaxKeys: 1,
    })

    await r2Client.send(command)
    logger.info('R2 (Cloudflare) configured successfully')
    return true
  } catch (err: any) {
    logger.error('R2 configuration error:', err)
    return false
  }
}

export default connectR2