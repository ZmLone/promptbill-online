import { NextRequest, NextResponse } from 'next/server';
import {
  parseAdminChunkPayload,
  toAdminParityRecord,
} from '../../../../lib/adminModelSchema';
import { verifyAdminRequest } from '../../../../lib/adminAuth';

export const dynamic = 'force-dynamic';

// Hard cap per chunk request so a single upload can never pressure server
// memory: chunk files are expected to be well under this (~40-80 KB each).
const MAX_RECORDS_PER_CHUNK = 250;

interface ChunkMergeRequestBody {
  dataset?: string;
  filename?: string;
  payload?: unknown;
}

export async function POST(req: NextRequest) {
  if (!verifyAdminRequest(req)) {
    return NextResponse.json({ ok: false, error: 'Admin authentication required.' }, { status: 401 });
  }

  let body: ChunkMergeRequestBody;
  try {
    body = (await req.json()) as ChunkMergeRequestBody;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const requestedDataset = body.dataset === 'pending' ? 'pending' : 'models';
  const parsed = parseAdminChunkPayload(body.payload);
  if (!parsed) {
    return NextResponse.json(
      {
        ok: false,
        error:
          'Chunk must be a plain array, a { models: [...] } wrapper, a { items: [...] } wrapper, or a numbered chunk file.',
      },
      { status: 400 }
    );
  }

  if (parsed.records.length > MAX_RECORDS_PER_CHUNK) {
    return NextResponse.json(
      {
        ok: false,
        error: `Chunk has ${parsed.records.length} records; maximum is ${MAX_RECORDS_PER_CHUNK} per upload. Split the file into smaller chunks.`,
      },
      { status: 413 }
    );
  }

  // Normalize ONLY this chunk's records. The full catalog is never loaded
  // here; the client merges the returned records by slug/queueId.
  const records =
    parsed.dataset === 'pending'
      ? parsed.records.map((item) => ({
          ...item,
          draftModel: toAdminParityRecord(item.draftModel ?? {}),
        }))
      : parsed.records.map((record) => toAdminParityRecord(record));

  return NextResponse.json({
    ok: true,
    dataset: parsed.dataset,
    requestedDataset,
    filename: typeof body.filename === 'string' ? body.filename : null,
    count: records.length,
    records,
  });
}
