PLUGIN_NAME=		hardware-health
PLUGIN_VERSION=		0.3.0
PLUGIN_COMMENT=		Hardware telemetry, health, and diagnostics
PLUGIN_MAINTAINER=	N/A
PLUGIN_WWW=		https://github.com/blackoutsecure/plugins/tree/master/sysutils/hardware-health
PLUGIN_LICENSE=		BSD2CLAUSE
PLUGIN_TIER=		4
PLUGIN_DEPENDS=		sqlite3 smartmontools dmidecode curl x86info

.if make(upgrade)
.error "Use make package and pkg add -f; delete-first upgrades are blocked to preserve local diagnostic state"
.endif

.include "../../Mk/plugins.mk"
