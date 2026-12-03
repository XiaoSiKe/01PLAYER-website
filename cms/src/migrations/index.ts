import * as migration_20261122_090742_initial from './20261122_090742_initial';
import * as migration_20261129_022130_player_profiles from './20261129_022130_player_profiles';
import * as migration_20261129_032053_community_login from './20261129_032053_community_login';
import * as migration_20261201_010000_player_bio from './20261201_010000_player_bio';
import * as migration_20261201_140000_huoye_project from './20261201_140000_huoye_project';
import * as migration_20261203_033000_business_order from './20261203_033000_business_order';
import * as migration_20261203_110000_yuanfang_partner from './20261203_110000_yuanfang_partner';

export const migrations = [
  {
    up: migration_20261122_090742_initial.up,
    down: migration_20261122_090742_initial.down,
    name: '20261122_090742_initial',
  },
  {
    up: migration_20261129_022130_player_profiles.up,
    down: migration_20261129_022130_player_profiles.down,
    name: '20261129_022130_player_profiles',
  },
  {
    up: migration_20261129_032053_community_login.up,
    down: migration_20261129_032053_community_login.down,
    name: '20261129_032053_community_login'
  },
  {
    up: migration_20261201_010000_player_bio.up,
    down: migration_20261201_010000_player_bio.down,
    name: '20261201_010000_player_bio',
  },
  {
    up: migration_20261201_140000_huoye_project.up,
    down: migration_20261201_140000_huoye_project.down,
    name: '20261201_140000_huoye_project',
  },
  {
    up: migration_20261203_033000_business_order.up,
    down: migration_20261203_033000_business_order.down,
    name: '20261203_033000_business_order',
  },
  {
    up: migration_20261203_110000_yuanfang_partner.up,
    down: migration_20261203_110000_yuanfang_partner.down,
    name: '20261203_110000_yuanfang_partner',
  },
];
