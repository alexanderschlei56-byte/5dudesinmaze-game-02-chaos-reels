"""Package fully settled CHAOS REELS books in Stake's static upload format."""

from argparse import ArgumentParser
from decimal import Decimal
import json
from pathlib import Path
from tempfile import TemporaryDirectory

import zstandard


MAX_WEIGHT = (1 << 64) - 1
# https://stake-engine.com/docs/math/math-file-format
MAX_BOOK_BYTES = 1 << 20
MAX_COMPRESSED_BYTES = (1 << 32) - 1
# The release targets odds better than Stake's typical max-win guidance.
MAX_WIN_ODDS_LIMIT = 10_000_000
BOOKS_FILE = 'books_BASE.jsonl.zst'
WEIGHTS_FILE = 'lookUpTable_BASE_0.csv'


def parse_row(line, line_number, previous_id, max_payout):
    def require(condition, message):
        if not condition:
            raise ValueError(f'Book line {line_number}: {message}')

    try:
        row = json.loads(line, parse_float=Decimal)
    except ValueError as error:
        raise ValueError(f'Book line {line_number}: invalid JSON') from error

    require(isinstance(row, dict), 'expected a weighted book object')
    book_id = row.get('id')
    weight = row.get('weight')
    payout = row.get('payoutMultiplier')
    events = row.get('events')

    require(type(book_id) is int and 0 <= book_id <= MAX_WEIGHT and book_id > previous_id,
            'IDs must be uint64 integers in increasing order')
    require(type(weight) is int and 0 <= weight <= MAX_WEIGHT, 'weight must be a uint64')
    require(type(payout) is int and 0 <= payout <= max_payout and payout % 10 == 0,
            'payout must be in Stake 0.10× steps within the supplied cap')
    require(isinstance(events, list) and len(events) >= 2, 'missing ordered events')
    for index, event in enumerate(events):
        require(isinstance(event, dict) and type(event.get('index')) is int and event['index'] == index,
                f'event {index} has an invalid index')
    require(events[0].get('type') == 'spin_start' and events[-1].get('type') == 'final',
            'spin_start and final must bracket the book')
    total_win = events[-1].get('totalWin')
    require(type(total_win) in (int, Decimal) and total_win * 100 == payout,
            'the final win must agree exactly with the settled payout')

    # Decode again to preserve the normal JSON number types in the output. Decimal is only
    # needed for checking exact agreement between the final event and the integer LUT.
    return json.loads(line), book_id, weight, payout


def write_package(source, output, max_payout, *, release=False):
    if type(max_payout) is not int or max_payout <= 0 or max_payout % 10:
        raise ValueError('The shared max payout must be a positive integer at Stake precision')
    if output.exists():
        raise FileExistsError(output)

    with TemporaryDirectory(prefix='.chaos-reels-books-', dir=output.parent) as temporary:
        staging = Path(temporary)
        previous_id, total_weight, weighted_payout = -1, 0, 0
        count = 0
        max_paid_payout = 0
        max_win_weight = 0

        with (source.open(encoding='utf-8') as rows,
              (staging / WEIGHTS_FILE).open('w', encoding='utf-8', newline='\n') as weights,
              (staging / BOOKS_FILE).open('wb') as compressed,
              zstandard.ZstdCompressor(level=9).stream_writer(compressed, closefd=False) as books):
            for line_number, line in enumerate(rows, 1):
                row, book_id, weight, payout = parse_row(line, line_number, previous_id, max_payout)
                previous_id = book_id
                total_weight += weight
                if total_weight > MAX_WEIGHT:
                    raise ValueError('Sum of weights exceeds uint64')
                weighted_payout += weight * payout
                count += 1
                if weight > 0:
                    max_paid_payout = max(max_paid_payout, payout)
                    if payout == max_payout:
                        max_win_weight += weight

                book = {'id': book_id, 'payoutMultiplier': payout, 'events': row['events']}
                payload = json.dumps(book, separators=(',', ':'), allow_nan=False).encode('utf-8')
                if len(payload) > MAX_BOOK_BYTES:
                    raise ValueError(f'Book line {line_number}: uncompressed Book exceeds 1 MiB')
                books.write(payload + b'\n')
                weights.write(f'{book_id},{weight},{payout}\n')

        if (staging / BOOKS_FILE).stat().st_size > MAX_COMPRESSED_BYTES:
            raise ValueError('Compressed Books file exceeds the Stake 4 GiB minus one byte limit')
        if not total_weight:
            raise ValueError('The package needs at least one outcome with positive weight')
        if not weighted_payout:
            raise ValueError('At least one positive-weight outcome must pay a nonzero amount')
        # The title targets 96.0%; the pinned SDK flags RTP above 96.7% in its guardrails.
        if release and not (96 * total_weight <= weighted_payout and 10 * weighted_payout <= 967 * total_weight):
            raise ValueError('Release BASE weighted RTP must be between 96.0% and 96.7%')
        if release and max_paid_payout != max_payout:
            raise ValueError('The configured maximum payout must have positive weight in the release package')
        if release and max_win_weight * MAX_WIN_ODDS_LIMIT <= total_weight:
            raise ValueError('Release maximum wins must be more frequent than 1 in 10,000,000')

        manifest = {'modes': [{'name': 'BASE', 'cost': 1, 'events': BOOKS_FILE, 'weights': WEIGHTS_FILE}]}
        (staging / 'index.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')

        output.mkdir()
        published = []
        try:
            for name in (BOOKS_FILE, WEIGHTS_FILE, 'index.json'):
                target = output / name
                (staging / name).rename(target)
                published.append(target)
        except OSError:
            for target in published:
                target.unlink()
            output.rmdir()
            raise

    return {
        'outcomes': count,
        'totalWeight': total_weight,
        'weightedRtp': str(Decimal(weighted_payout) / (total_weight * 100)),
        'maxPaidPayoutMultiplier': max_paid_payout,
        'maxWinWeight': max_win_weight,
    }


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('input', type=Path, help='ordered JSONL of settled, weighted books')
    parser.add_argument('output', type=Path, help='a new directory for Stake upload files')
    parser.add_argument('--max-payout', required=True, type=int, help='shared Math cap in integer book units')
    parser.add_argument('--release', action='store_true', help='enforce release RTP and maximum-win frequency')
    args = parser.parse_args()
    print(json.dumps(write_package(args.input, args.output, args.max_payout, release=args.release)))


if __name__ == '__main__':
    main()
