const SubChunk118 = require('../1.18/SubChunk')
const { StorageType } = require('../common/constants')
const PalettedStorage = require('../common/PalettedStorage')

function plainStates (states = {}) {
  return Object.fromEntries(
    Object.entries(states).map(([key, value]) => [key, value?.value ?? value])
  )
}

class SubChunk126 extends SubChunk118 {
  runtimeIdToStateId (runtimeId) {
    const runtimeBlock = this.registry.blocksByRuntimeId?.[runtimeId]
    if (runtimeBlock?.stateId != null) return runtimeBlock.stateId

    const networkState = this.registry.blockStates?.[runtimeId]
    if (networkState?.name) {
      const block = this.Block.fromProperties(
        networkState.name.replace(/^minecraft:/, ''),
        plainStates(networkState.states),
        0
      )
      if (block?.stateId != null) return block.stateId
    }

    if (this.registry.blocksByStateId?.[runtimeId]) return runtimeId
    return runtimeId
  }

  stateIdToRuntimeId (stateId) {
    const direct = this.registry.blockNetworkRuntimeIdsByStateId?.[stateId]
    if (Number.isFinite(direct)) return direct

    if (!this._runtimeIdByStateId) {
      this._runtimeIdByStateId = new Map()
      for (let runtimeId = 0; runtimeId < (this.registry.blockStates?.length ?? 0); runtimeId++) {
        const networkState = this.registry.blockStates[runtimeId]
        if (!networkState?.name) continue

        const block = this.Block.fromProperties(
          networkState.name.replace(/^minecraft:/, ''),
          plainStates(networkState.states),
          0
        )
        if (block?.stateId != null && !this._runtimeIdByStateId.has(block.stateId)) {
          this._runtimeIdByStateId.set(block.stateId, runtimeId)
        }
      }
    }

    return this._runtimeIdByStateId.get(stateId) ?? stateId
  }

  loadRuntimePalette (storageLayer, stream, paletteSize) {
    this.palette[storageLayer] = []

    for (let i = 0; i < paletteSize; i++) {
      const runtimeId = stream.readZigZagVarInt()
      const stateId = this.runtimeIdToStateId(runtimeId)
      const block = this.registry.blocksByStateId?.[stateId] || this.registry.blockStates?.[runtimeId]
      this.palette[storageLayer][i] = { ...block, stateId, count: 0 }
    }
  }

  loadPalettedBlocks (storageLayer, stream, bitsPerBlock, format) {
    if ((format === StorageType.Runtime) && (bitsPerBlock === 0)) {
      this.palette[storageLayer] = []
      this.blocks[storageLayer] = new PalettedStorage(1)
      const stateId = this.runtimeIdToStateId(stream.readZigZagVarInt())
      this.addToPalette(storageLayer, stateId)
      return
    }
    return super.loadPalettedBlocks(...arguments)
  }

  writeStorage (stream, storageLayer, format) {
    if (format !== StorageType.Runtime) return super.writeStorage(...arguments)

    const storage = this.blocks[storageLayer]
    let paletteType = storage.bitsPerBlock << 1
    paletteType |= 1
    stream.writeUInt8(paletteType)

    if (this.palette[storageLayer].length === 1) {
      stream.writeZigZagVarInt(this.stateIdToRuntimeId(this.palette[storageLayer][0].stateId))
      return
    }

    storage.write(stream)
    stream.writeZigZagVarInt(this.palette[storageLayer].length)
    for (const block of this.palette[storageLayer]) {
      stream.writeZigZagVarInt(this.stateIdToRuntimeId(block.stateId))
    }
  }
}

module.exports = SubChunk126
