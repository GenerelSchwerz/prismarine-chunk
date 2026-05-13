const ChunkColumn118 = require('../1.18/ChunkColumn')
const SubChunk = require('./SubChunk')
const { BlobType } = require('../common/BlobCache')
const { StorageType } = require('../common/constants')
const Stream = require('../common/Stream')
const nbt = require('prismarine-nbt')

class ChunkColumn126 extends ChunkColumn118 {
  Section = SubChunk

  networkDecodeNoCache (buffer, sectionCount) {
    const stream = buffer instanceof Buffer ? new Stream(buffer) : buffer

    if (sectionCount !== -1 && sectionCount !== -2) {
      this.sections = []
      for (let i = 0; i < sectionCount; i++) {
        const section = new SubChunk(this.registry, this.Block, { y: i, subChunkVersion: this.subChunkVersion })
        section.decode(StorageType.Runtime, stream)
        this.setSection(i, section)
      }
    }

    this.loadBiomes(stream, StorageType.Runtime)
    const borderBlocks = stream.readBuffer(stream.readZigZagVarInt())
    if (borderBlocks.length) {
      throw new Error(`Can't handle border blocks (length: ${borderBlocks.length})`)
    }

    let startOffset = stream.readOffset
    while (stream.peek() === 0x0A) {
      const { data, metadata } = nbt.protos.littleVarint.parsePacketBuffer('nbt', stream.buffer, startOffset)
      stream.readOffset += metadata.size
      startOffset += metadata.size
      this.addBlockEntity(data)
    }
  }

  async networkDecodeSubChunkNoCache (y, buffer) {
    const stream = new Stream(buffer)
    const section = new SubChunk(this.registry, this.Block, { y, subChunkVersion: this.subChunkVersion })
    section.decode(StorageType.Runtime, stream)
    this.setSection(y, section)

    let startOffset = stream.readOffset
    while (stream.peek() === 0x0A) {
      const { data, metadata } = nbt.protos.littleVarint.parsePacketBuffer('nbt', buffer, startOffset)
      stream.readOffset += metadata.size
      startOffset += metadata.size
      this.addBlockEntity(data)
    }
  }

  async networkDecodeSubChunk (blobs, blobStore, payload) {
    if (payload) {
      const nbtStream = new Stream(payload)
      let startOffset = 0
      while (nbtStream.peekUInt8() === 0x0A) {
        const { data, metadata } = nbt.protos.littleVarint.parsePacketBuffer('nbt', payload, startOffset)
        nbtStream.readOffset += metadata.size
        startOffset += metadata.size
        this.addBlockEntity(data)
      }
    }

    const misses = []
    for (const blob of blobs) {
      if (!blobStore.has(blob.toString())) {
        misses.push(blob)
      }
    }
    if (misses.length > 0) return misses

    this.sections = []
    this.sectionsLen = 0
    for (const blob of blobs) {
      const entry = blobStore.get(blob.toString())
      if (entry.type !== BlobType.ChunkSection) continue

      const stream = new Stream(entry.buffer)
      const subchunk = new SubChunk(this.registry, this.Block, { y: blob.y, subChunkVersion: this.subChunkVersion })
      await subchunk.decode(StorageType.Runtime, stream)
      this.setSection(subchunk.y, subchunk)
    }

    return misses
  }
}

module.exports = ChunkColumn126
