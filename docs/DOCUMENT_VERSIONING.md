# Document Versioning - Backend Requirements

This document outlines the backend API requirements for implementing document versioning and replacement functionality (Issue #812).

## Overview

The frontend currently supports uploading documents but lacks the ability to replace an existing document while maintaining its history. This feature requires backend support for versioned document storage.

## Backend API Requirements

### 1. Document Replacement Endpoint

**Endpoint:** `PUT /api/documents/:id`

**Purpose:** Replace an existing document with a new version while preserving history.

**Request:**
```typescript
{
  file: File | Blob,
  ipfsHash: string,
  metadata?: {
    name?: string,
    description?: string,
    tags?: string[]
  }
}
```

**Response:**
```typescript
{
  id: number | string,
  version: number,
  ipfsHash: string,
  uploadedAt: Date,
  uploadedBy: string,
  previousVersion: number | null
}
```

### 2. Document History Endpoint

**Endpoint:** `GET /api/documents/:id/history`

**Purpose:** Retrieve the complete version history for a document.

**Response:**
```typescript
{
  documentId: number | string,
  versions: Array<{
    version: number,
    ipfsHash: string,
    uploadedAt: Date,
    uploadedBy: string,
    name: string,
    size: number,
    type: string,
    changeNote?: string
  }>,
  currentVersion: number
}
```

### 3. Get Specific Version

**Endpoint:** `GET /api/documents/:id/versions/:version`

**Purpose:** Retrieve metadata and content hash for a specific version.

**Response:**
```typescript
{
  version: number,
  ipfsHash: string,
  uploadedAt: Date,
  uploadedBy: string,
  name: string,
  size: number,
  type: string,
  metadata: DocumentMetadata
}
```

## Database Schema Suggestions

### documents table
```sql
CREATE TABLE documents (
  id SERIAL PRIMARY KEY,
  current_version INTEGER NOT NULL,
  entity_type VARCHAR(50) NOT NULL, -- 'Loan', 'Treasury', etc.
  entity_id INTEGER NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  created_by VARCHAR(56) NOT NULL, -- Stellar address
  
  INDEX idx_entity (entity_type, entity_id)
);
```

### document_versions table
```sql
CREATE TABLE document_versions (
  id SERIAL PRIMARY KEY,
  document_id INTEGER NOT NULL REFERENCES documents(id),
  version INTEGER NOT NULL,
  ipfs_hash VARCHAR(64) NOT NULL,
  name VARCHAR(255) NOT NULL,
  type VARCHAR(100),
  size BIGINT NOT NULL,
  uploaded_at TIMESTAMP NOT NULL DEFAULT NOW(),
  uploaded_by VARCHAR(56) NOT NULL, -- Stellar address
  change_note TEXT,
  
  UNIQUE (document_id, version),
  INDEX idx_document_version (document_id, version)
);
```

## Frontend Integration Points

### Current Components to Extend

1. **DocumentUpload.tsx**
   - Add "replace mode" prop for existing documents
   - Show current version info when replacing
   - Add optional change note input

2. **DocumentViewer.tsx**
   - Add version history timeline/dropdown
   - Show "Current version" badge
   - Add "View previous versions" button
   - Display version metadata (version number, upload date, uploader)

3. **DocumentHistory.tsx**
   - Extend to show version changes
   - Add ability to view/download specific versions
   - Show diff between versions (optional)

## Example Frontend Usage (Future)

```typescript
// Replace a document
const handleReplace = async (documentId: number, newFile: File) => {
  const response = await replaceDocument(documentId, {
    file: newFile,
    ipfsHash: await uploadToIPFS(newFile),
    metadata: {
      changeNote: "Updated with latest figures"
    }
  });
  
  // Response includes new version info
  console.log(`Document updated to version ${response.version}`);
};

// View history
const history = await getDocumentHistory(documentId);
history.versions.forEach(v => {
  console.log(`Version ${v.version}: ${v.name} by ${v.uploadedBy}`);
});
```

## Security Considerations

1. **Authorization**
   - Only document owner or admins should replace documents
   - Version history should respect document permissions
   - Validate that the user has permission to modify the specific entity (loan/treasury)

2. **Validation**
   - Verify IPFS hash matches uploaded content
   - Enforce file size limits per version
   - Prevent version number manipulation

3. **Audit Trail**
   - Log all replacements with timestamps
   - Track who made each change
   - Maintain immutable history (no deletion of old versions)

## Implementation Priority

1. **Phase 1:** Backend API endpoints and database schema
2. **Phase 2:** Frontend DocumentUpload component "replace" mode
3. **Phase 3:** Version history UI in DocumentViewer
4. **Phase 4:** Version comparison and diff tools (optional)

## Related Issues

- Issue #812: Allow replacing an uploaded document without losing history entries
- Future: Document version diffing
- Future: Document rollback functionality

## Status

- ✅ Frontend foundation ready
- ⏳ Awaiting backend implementation
- ⏳ Database schema design needed
- ⏳ API endpoint implementation needed
