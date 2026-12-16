// Cohorts module service: checks the input, decides the errors, and calls the repository.
// It never uses req or res.

import { parseId, parseInput } from '../../common/schemas'
import { HttpError } from '../../errors/HttpError'
import { cohortRepository, type Track } from './cohortRepository'
import { listTracksSchema } from './cohortSchema'

export const cohortService = {
  async listTracks(query: unknown): Promise<Track[]> {
    const filters = parseInput(listTracksSchema, query)
    return cohortRepository.findTracks(filters)
  },

  async getTrack(value: unknown): Promise<Track> {
    const id = parseId(value, 'Track id')
    const track = await cohortRepository.findTrackById(id)

    if (!track) {
      throw new HttpError(404, 'Track not found.')
    }

    return track
  },
}
